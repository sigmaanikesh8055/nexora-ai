import { randomBytes } from "node:crypto";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { users, sessions } from "@/db/schema";
import {
  address,
  limit,
  readBody,
  fail,
  passwordHash,
  checkPassword,
  hash,
  openSession,
  prepareSession,
  deliverSession,
  currentUser,
  closeSession,
  requireUser,
  AppError,
} from "@/server/security";
import { createAccount } from "@/server/workspace";
const emailField = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254)
  .transform((x) => x.toLowerCase());
const passwordField = z
  .string()
  .min(10, "Use at least 10 characters for your password.")
  .max(128);
export async function POST(req: Request) {
  try {
    const body = await readBody(req, 10000);
    const embedded = z.boolean().default(false).parse(body.embedded);
    const source = address(req);
    await limit(
      `account:${source}`,
      source === "shared-ingress" ? 240 : 40,
      900000,
    );
    if (body.action === "signup") {
      const { name, email, password, enabledProducts } = z
        .object({
          name: z.string().trim().min(2, "Enter your full name.").max(80),
          email: emailField,
          password: passwordField,
          enabledProducts: z
            .array(z.enum(["business", "learning", "personal"]))
            .max(3)
            .default(["personal"]),
        })
        .parse(body);
      const recoveryCode = randomBytes(16).toString("hex").toUpperCase();
      const grant = await prepareSession(req, embedded);
      const id = await createAccount(
        name,
        email,
        await passwordHash(password),
        hash(recoveryCode),
        enabledProducts,
        grant,
      );
      await deliverSession(grant);
      return Response.json(
        { ok: true, accountId: id, recoveryCode },
        { status: 200, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (body.action === "login") {
      const { email, password } = z
        .object({ email: emailField, password: z.string().min(1).max(128) })
        .parse(body);
      await limit(`login:${email}`, 12, 900000);
      const [u] = await db
        .select()
        .from(users)
        .where(and(eq(users.email, email), eq(users.demo, false)))
        .limit(1);
      // Perform the same expensive verification for unknown and known login identifiers.
      const matches = await checkPassword(
        password,
        u?.passwordHash ||
          "243c5af939456487cb8615486e73402c:" + "0".repeat(128),
      );
      if (!u || !matches)
        throw new AppError("The email or password is incorrect.", 401);
      await openSession(u.id, req, embedded, u.passwordHash);
      return Response.json(
        { ok: true, accountId: u.id },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (body.action === "reset") {
      const { email, code, password } = z
        .object({
          email: emailField,
          code: z
            .string()
            .trim()
            .max(96)
            .transform((s) => s.replace(/[\s-]/g, "").toUpperCase())
            .pipe(
              z
                .string()
                .regex(
                  /^[A-F0-9]{32}$/,
                  "Enter the recovery code saved when you registered.",
                ),
            ),
          password: passwordField,
        })
        .parse(body);
      await limit(`recover:${email}`, 5, 900000);
      const nextCode = randomBytes(16).toString("hex").toUpperCase();
      const newHash = await passwordHash(password);
      await db.transaction(async (tx) => {
        const [u] = await tx
          .update(users)
          .set({ passwordHash: newHash, recoveryHash: hash(nextCode) })
          .where(
            and(
              eq(users.email, email),
              eq(users.recoveryHash, hash(code)),
              eq(users.demo, false),
            ),
          )
          .returning({ id: users.id });
        if (!u)
          throw new AppError("The email and recovery code do not match.", 400);
        await tx.delete(sessions).where(eq(sessions.userId, u.id));
      });
      await closeSession();
      return Response.json({ ok: true, recoveryCode: nextCode });
    }
    if (body.action === "rotate-recovery") {
      const u = await requireUser();
      await limit("rotate-recovery:" + u.id, 5, 900000);
      const password = z.string().min(1).max(128).parse(body.password);
      if (!(await checkPassword(password, u.passwordHash)))
        throw new AppError("The current password is incorrect.", 403);
      const recoveryCode = randomBytes(16).toString("hex").toUpperCase();
      const [changed] = await db
        .update(users)
        .set({ recoveryHash: hash(recoveryCode) })
        .where(and(eq(users.id, u.id), eq(users.passwordHash, u.passwordHash)))
        .returning({ id: users.id });
      if (!changed)
        throw new AppError("Your credentials changed. Sign in again.", 409);
      return Response.json(
        { ok: true, recoveryCode },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (body.action === "logout") {
      await closeSession();
      return Response.json({ ok: true });
    }
    if (body.action === "delete") {
      const u = await requireUser();
      if (body.confirmation !== "DELETE")
        throw new AppError("Type DELETE to confirm account deletion.");
      if (
        !(await checkPassword(
          z.string().max(128).parse(body.password),
          u.passwordHash,
        ))
      )
        throw new AppError("Password confirmation is incorrect.", 403);
      await db.delete(users).where(eq(users.id, u.id));
      await closeSession();
      return Response.json({ ok: true });
    }
    throw new AppError("Unknown account action.");
  } catch (e) {
    return fail(e);
  }
}

export const dynamic = "force-dynamic";
/** Lightweight cookie round-trip: do not serialize profile, hashes, tokens or workspace records. */
export async function GET() {
  try {
    const u = await currentUser();
    return Response.json(
      { authenticated: !!u, accountId: u?.id ?? null },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
          Vary: "Cookie",
        },
      },
    );
  } catch (error) {
    return fail(error);
  }
}
