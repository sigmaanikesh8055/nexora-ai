import "server-only";
import { createPublicKey, randomBytes, verify as verifySignature } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { safeDestination } from "@/lib/auth-navigation";
import { createAccount } from "@/server/workspace";
import {
  hash,
  deliverSession,
  openSession,
  passwordHash,
  prepareSession,
  randomKey,
} from "@/server/security";

export const dynamic = "force-dynamic";

type GoogleClaims = {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nonce?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
};

function decodePart(value: string) {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
}

async function verifyGoogleIdToken(token: string, clientId: string, nonce: string) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid Google identity token.");
  const header = decodePart(parts[0]);
  const claims = decodePart(parts[1]) as GoogleClaims;
  if (header.alg !== "RS256" || typeof header.kid !== "string")
    throw new Error("Unsupported Google identity token.");

  const keysResponse = await fetch("https://www.googleapis.com/oauth2/v3/certs", {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!keysResponse.ok) throw new Error("Google sign-in could not be verified.");
  const keySet = (await keysResponse.json()) as { keys?: JsonWebKey[] };
  const jwk = keySet.keys?.find((key) => (key as JsonWebKey & { kid?: string }).kid === header.kid);
  if (!jwk) throw new Error("Google signing key was not found.");
  const publicKey = createPublicKey({ key: jwk as never, format: "jwk" });
  const valid = verifySignature(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    publicKey,
    Buffer.from(parts[2], "base64url"),
  );
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (
    !valid ||
    !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss || "") ||
    !audience.includes(clientId) ||
    !claims.exp ||
    claims.exp <= Math.floor(Date.now() / 1000) ||
    claims.nonce !== nonce ||
    !claims.sub ||
    !claims.email ||
    claims.email_verified !== true
  ) {
    throw new Error("Google could not verify this account. Please try again.");
  }
  return {
    sub: claims.sub,
    email: claims.email.trim().toLowerCase(),
    name: (claims.name || claims.email.split("@")[0]).trim().slice(0, 80) || "Nexora user",
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const rawState = jar.get("nexora_google_oauth")?.value;
  jar.delete("nexora_google_oauth");
  const fail = (reason: string) =>
    NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, url.origin));

  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret || !rawState) return fail("google_failed");

    let saved: { state: string; nonce: string; destination: string };
    try {
      saved = JSON.parse(rawState);
    } catch {
      return fail("google_failed");
    }
    const state = url.searchParams.get("state") || "";
    if (!state || state !== saved.state || !/^[a-f0-9]{64}$/.test(state))
      return fail("google_state");

    const providerError = url.searchParams.get("error");
    const code = url.searchParams.get("code");
    if (providerError || !code) return fail("google_cancelled");

    const callback = new URL("/api/auth/google/callback", url.origin).toString();
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callback,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenResponse.ok) return fail("google_token");
    const tokens = (await tokenResponse.json()) as { id_token?: string };
    if (!tokens.id_token) return fail("google_token");
    const identity = await verifyGoogleIdToken(tokens.id_token, clientId, saved.nonce);

    let [account] = await db.select().from(users).where(and(eq(users.googleSub, identity.sub), eq(users.demo, false))).limit(1);
    if (!account) {
      const [byEmail] = await db.select().from(users).where(and(eq(users.email, identity.email), eq(users.demo, false))).limit(1);
      if (byEmail) {
        if (byEmail.googleSub && byEmail.googleSub !== identity.sub)
          return fail("google_account_conflict");
        if (!byEmail.googleSub) {
          await db.update(users)
            .set({ googleSub: identity.sub })
            .where(and(eq(users.id, byEmail.id), eq(users.demo, false), isNull(users.googleSub)));
        }
        [account] = await db.select().from(users).where(eq(users.id, byEmail.id)).limit(1);
        if (!account || account.googleSub !== identity.sub) return fail("google_account_conflict");
      } else {
        const grant = await prepareSession(req, false);
        const generatedPassword = await passwordHash(randomKey());
        const recoveryHash = hash(randomBytes(32).toString("hex"));
        try {
          const id = await createAccount(
            identity.name,
            identity.email,
            generatedPassword,
            recoveryHash,
            ["business", "learning", "personal"],
            grant,
          );
          await db.update(users).set({ googleSub: identity.sub }).where(eq(users.id, id));
          account = (await db.select().from(users).where(eq(users.id, id)).limit(1))[0];
          if (!account) return fail("google_failed");
          await deliverSession(grant);
          return NextResponse.redirect(new URL(safeDestination(saved.destination), url.origin));
        } catch (error) {
          // A simultaneous registration may have claimed this email. Only link it
          // after Google has returned a verified email address.
          const [raced] = await db.select().from(users).where(and(eq(users.email, identity.email), eq(users.demo, false))).limit(1);
          if (!raced) throw error;
          if (raced.googleSub && raced.googleSub !== identity.sub) return fail("google_account_conflict");
          if (!raced.googleSub) {
            await db.update(users).set({ googleSub: identity.sub })
              .where(and(eq(users.id, raced.id), eq(users.demo, false), isNull(users.googleSub)));
          }
          account = (await db.select().from(users).where(eq(users.id, raced.id)).limit(1))[0];
          if (!account || account.googleSub !== identity.sub) return fail("google_account_conflict");
        }
      }
    }

    await openSession(account.id, req);
    return NextResponse.redirect(new URL(safeDestination(saved.destination), url.origin));
  } catch (error) {
    console.error("[nexora] Google sign-in failed", error instanceof Error ? error.name : "unknown");
    return fail("google_failed");
  }
}
