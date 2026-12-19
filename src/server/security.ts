import "server-only";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sessions, users, rateLimits } from "@/db/schema";
import { and, eq, gt, sql, inArray, desc } from "drizzle-orm";
import { ZodError } from "zod";
import { validRequestOrigin, sessionIsSecure } from "./site";
const scryptAsync = promisify(scrypt);
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const randomKey = () => randomBytes(32).toString("hex");
export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
export async function passwordHash(value: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await scryptAsync(value, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}
export async function checkPassword(value: string, stored: string) {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const derived = (await scryptAsync(value, salt, 64)) as Buffer;
  const target = Buffer.from(key, "hex");
  return target.length === derived.length && timingSafeEqual(derived, target);
}
const SESSION = "nexora_session";
const EMBEDDED_SESSION = "__Host-nexora_embedded";
const AGE = 30 * 86400;
async function presentedSessionHashes() {
  const jar = await cookies();
  return [jar.get(SESSION)?.value, jar.get(EMBEDDED_SESSION)?.value]
    .filter((s): s is string => !!s && /^[0-9a-f]{64}$/.test(s))
    .map(hash);
}
export async function currentUser() {
  const keys = await presentedSessionHashes();
  if (!keys.length) return null;
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        inArray(sessions.hash, keys),
        gt(sessions.expiresAt, new Date()),
        eq(users.demo, false),
      ),
    )
    .orderBy(desc(sessions.expiresAt))
    .limit(1);
  return row?.user || null;
}
export async function requireUser() {
  const u = await currentUser();
  if (!u) throw new AppError("Sign in to access your private workspace.", 401);
  return u;
}
export async function prepareSession(req: Request, embedded: boolean) {
  const token = randomKey();
  const partitioned = embedded === true;
  const secure = partitioned || sessionIsSecure(req);
  return {
    token,
    hash: hash(token),
    previous: await presentedSessionHashes(),
    expiresAt: new Date(Date.now() + AGE * 1000),
    name: partitioned ? EMBEDDED_SESSION : SESSION,
    partitioned,
    secure,
  };
}
export type SessionGrant = Awaited<ReturnType<typeof prepareSession>>;
export async function storeSession(
  tx: Pick<typeof db, "delete" | "insert">,
  id: string,
  grant: SessionGrant,
) {
  if (grant.previous.length)
    await tx.delete(sessions).where(inArray(sessions.hash, grant.previous));
  await tx
    .insert(sessions)
    .values({ hash: grant.hash, userId: id, expiresAt: grant.expiresAt });
}
export async function deliverSession(grant: SessionGrant) {
  (await cookies()).set(grant.name, grant.token, {
    httpOnly: true,
    secure: grant.secure,
    sameSite: grant.partitioned ? "none" : "lax",
    partitioned: grant.partitioned,
    path: "/",
    maxAge: AGE,
  });
}
export async function openSession(
  id: string,
  req: Request,
  embedded = false,
  expectedHash?: string,
) {
  const grant = await prepareSession(req, embedded);
  await db.transaction(async (tx) => {
    const [account] = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.id, id),
          eq(users.demo, false),
          expectedHash ? eq(users.passwordHash, expectedHash) : undefined,
        ),
      )
      .limit(1)
      .for("share");
    if (!account)
      throw new AppError(
        "Your credentials changed. Please sign in again.",
        401,
      );
    await storeSession(tx, id, grant);
  });
  await deliverSession(grant);
}
export async function closeSession() {
  const keys = await presentedSessionHashes();
  if (keys.length)
    await db.delete(sessions).where(inArray(sessions.hash, keys));
  const jar = await cookies();
  jar.delete(SESSION);
  jar.set(EMBEDDED_SESSION, "", {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    partitioned: true,
    path: "/",
    maxAge: 0,
  });
}
export async function limit(key: string, max: number, windowMs = 60000) {
  const bucket = Math.floor(Date.now() / windowMs);
  const [row] = await db
    .insert(rateLimits)
    .values({
      key: hash(`${key}:${bucket}`),
      expiresAt: new Date((bucket + 1) * windowMs),
    })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  if (row.count > max)
    throw new AppError(
      "Too many requests. Please try again after a short break.",
      429,
      Math.max(1, Math.ceil(((bucket + 1) * windowMs - Date.now()) / 1000)),
    );
}
export const address = (req: Request) => {
  if (process.env.NETLIFY === "true")
    return (
      req.headers.get("x-nf-client-connection-ip")?.slice(0, 70) ||
      "shared-ingress"
    );
  if (process.env.TRUST_PROXY_HEADERS === "true")
    return (
      req.headers.get("x-real-ip")?.slice(0, 70) ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 70) ||
      "shared-ingress"
    );
  return "shared-ingress";
};
export async function readBody(req: Request, max = 140000) {
  if (!validRequestOrigin(req))
    throw new AppError(
      "Open Nexora in its own tab and try again. This request came from an unrecognized site.",
      403,
    );
  if (
    req.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new AppError("Use a JSON request.", 415);
  if (Number(req.headers.get("content-length")) > max)
    throw new AppError("This request is too large.", 413);
  if (!req.body) throw new AppError("No form data was received.");
  const reader = req.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        void reader.cancel().catch(() => {});
        throw new AppError("This request is too large.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const value = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
    );
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error();
    return value;
  } catch {
    throw new AppError("Invalid form data. Reload the page and try again.");
  }
}
export function fail(err: unknown) {
  if (err instanceof ZodError)
    return Response.json(
      { error: err.issues[0]?.message || "Invalid input." },
      { status: 400 },
    );
  if (err instanceof AppError)
    return Response.json({ error: err.message }, { status: err.status });
  const candidate = err as { code?: string; cause?: { code?: string } } | null;
  const code = candidate?.cause?.code || candidate?.code || "";
  const unavailable =
    [
      "ECONNREFUSED",
      "ECONNRESET",
      "ENOTFOUND",
      "ETIMEDOUT",
      "42P01",
      "42703",
      "53300",
      "57P01",
      "57P03",
    ].includes(code) || code.startsWith("08");
  const reference = randomBytes(5).toString("hex");
  console.error("[nexora] Request failed", {
    reference,
    kind: err instanceof Error ? err.name : "unknown",
    ...(unavailable ? { category: "storage-unavailable" } : {}),
  });
  return Response.json(
    {
      error: unavailable
        ? "Workspace storage is temporarily unavailable. Please try again shortly."
        : "The request could not be completed. Check the saved state before trying again.",
      reference,
    },
    {
      status: unavailable ? 503 : 500,
      headers: {
        "Cache-Control": "private, no-store",
        ...(unavailable ? { "Retry-After": "15" } : {}),
      },
    },
  );
}
