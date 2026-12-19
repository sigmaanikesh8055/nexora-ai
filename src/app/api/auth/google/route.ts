import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { safeDestination } from "@/lib/auth-navigation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", req.url));
  }

  const state = randomBytes(32).toString("hex");
  const nonce = randomBytes(32).toString("hex");
  const destination = safeDestination(new URL(req.url).searchParams.get("next"));
  const secure = new URL(req.url).protocol === "https:";
  const jar = await cookies();
  jar.set("nexora_google_oauth", JSON.stringify({ state, nonce, destination }), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600,
  });

  const callback = new URL("/api/auth/google/callback", req.url).toString();
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    prompt: "select_account",
  }).toString();

  return NextResponse.redirect(authorize);
}
