"use client";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  BookOpen,
  BriefcaseBusiness,
  Orbit,
  ExternalLink,
  WifiOff,
  Check,
  ArrowLeft,
} from "lucide-react";
import { api, useApp } from "./provider";
import { Brand, Busy } from "./ui";
import { ThemeButton } from "./navigation-tools";
import { RecoveryCode } from "./recovery";
import { safeDestination } from "@/lib/auth-navigation";
const noop = () => () => {};
const watchNetwork = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};
export async function verifyBrowserSession(expected: string) {
  for (let i = 0; i < 2; i++) {
    const r = await fetch("/api/account", {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok)
      throw new Error(
        "The account service is unavailable. Please try again shortly.",
      );
    const s = await r.json();
    if (s.authenticated === true && s.accountId === expected) return true;
    if (!i) await new Promise((resolve) => setTimeout(resolve, 140));
  }
  return false;
}
export function AuthPage({ mode }: { mode: "login" | "signup" | "reset" }) {
  const { data } = useApp();
  const params = useSearchParams();
  const destination = safeDestination(params.get("next"));
  const embedded = useSyncExternalStore(
    noop,
    () => window.self !== window.top,
    () => false,
  );
  const online = useSyncExternalStore(
    watchNetwork,
    () => navigator.onLine,
    () => true,
  );
  const signup = mode === "signup",
    reset = mode === "reset";
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [saved, setSaved] = useState(false);
  const [account, setAccount] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [other, setOther] = useState(false);
  const [password, setPassword] = useState("");
  const sending = useRef(false);
  const destParam = "?next=" + encodeURIComponent(destination);
  const loginHref = "/login" + destParam;
  const picked = params.get("product");
  const initialProduct = ["business", "learning", "personal"].includes(
    picked || "",
  )
    ? picked
    : "personal";
  async function enter(id: string) {
    setBlocked(false);
    if (!(await verifyBrowserSession(id))) {
      setBlocked(true);
      return;
    }
    window.location.replace(destination);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending.current) return;
    if (!online) {
      setErr("Connect to the internet before submitting this form.");
      return;
    }
    sending.current = true;
    setBusy(true);
    setErr("");
    setBlocked(false);
    const f = new FormData(e.currentTarget);
    try {
      const result = await api<{
        ok: boolean;
        accountId?: string;
        recoveryCode?: string;
      }>("/api/account", {
        action: mode,
        name: String(f.get("name") || "").trim(),
        email: String(f.get("email") || "").trim(),
        password: f.get("password"),
        code: f.get("code") || undefined,
        enabledProducts: f.getAll("enabledProducts"),
        embedded: window.self !== window.top,
      });
      if (result.recoveryCode) {
        setCode(result.recoveryCode);
        setPassword("");
        setAccount(result.accountId || "");
        if (!reset && result.accountId) {
          try {
            setBlocked(!(await verifyBrowserSession(result.accountId)));
          } catch {
            setErr(
              "Your account was created. Save your recovery code, then sign in again when connected.",
            );
          }
        }
      } else if (result.accountId) {
        setAccount(result.accountId);
        await enter(result.accountId);
      } else {
        throw new Error(
          "The sign-in response was incomplete. Please sign in again.",
        );
      }
    } catch (error) {
      setErr(
        error instanceof Error && error.name === "TimeoutError"
          ? "The connection timed out. Check your network and try again."
          : (error as Error).message,
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  const feedback = (
    <>
      {!online && (
        <div className="auth-feedback" role="status">
          <WifiOff size={15} />
          <p>You’re offline. Account access requires a connection.</p>
        </div>
      )}
      {err && (
        <div className="form-error" role="alert">
          {err}
        </div>
      )}
      {blocked && (
        <div className="cookie-help" role="alert">
          <strong>Your browser did not retain the session.</strong>
          <p>
            {signup
              ? "Your account exists. Save the recovery code below; do not register again. "
              : ""}
            Open Nexora in a regular browser tab and sign in. Allow this site’s
            cookies if prompted.
          </p>
          <a
            href={loginHref}
            target="_blank"
            rel="noopener noreferrer"
            className="button secondary small"
          >
            Open sign-in in a new tab
            <ExternalLink size={12} />
          </a>
        </div>
      )}
    </>
  );
  return (
    <div className="auth-page account-gateway">
      <aside className="auth-art">
        <Link href="/home" aria-label="Nexora home">
          <Brand />
        </Link>
        <div className="auth-art-copy">
          <div className="welcome-eyebrow">
            <span className="signal-dot" />
            THE CONNECTED WORKSPACE
          </div>
          <h1>
            Your work.
            <br />
            <em>Better connected.</em>
          </h1>
          <p>
            Run your business, build a skill, and plan your next step. All in
            one private workspace.
          </p>
          <div className="auth-product-line">
            <span>
              <BriefcaseBusiness size={14} />
              Business
            </span>
            <i />
            <span>
              <BookOpen size={14} />
              Learn
            </span>
            <i />
            <span>
              <Orbit size={14} />
              Personal
            </span>
          </div>
        </div>
        <span className="auth-art-foot">
          <LockKeyhole size={11} /> NEXORA PLATFORM <i /> PRIVATE ACCESS
        </span>
      </aside>
      <main className="auth-main">
        <div className="auth-top">
          <Link href="/home" aria-label="Nexora home" className="mobile-brand">
            <Brand />
          </Link>
          <Link href="/home" className="text-link">
            <ArrowLeft size={13} />
            Platform overview
          </Link>
          <ThemeButton />
        </div>
        {data && !other && !code && !reset ? (
          <div className="auth-form">
            <span className="auth-icon">
              <ShieldCheck size={23} />
            </span>
            <div className="eyebrow">ACTIVE SESSION</div>
            <h2>You’re signed in.</h2>
            <p>
              Continue to the private workspace for{" "}
              <strong>{data.profile.email}</strong>.
            </p>
            <Link className="button primary full-width" href={destination}>
              Open workspace
              <ArrowRight size={14} />
            </Link>
            <button
              className="text-link auth-switch"
              onClick={() => setOther(true)}
            >
              Use a different account
            </button>
          </div>
        ) : code ? (
          <div className="auth-form recovery-step">
            <span className="auth-icon">
              <KeyRound size={23} />
            </span>
            <div className="eyebrow">
              {reset ? "PASSWORD UPDATED" : "ACCOUNT CREATED"} / RECOVERY
            </div>
            <h2>Save your recovery code</h2>
            <p>
              {reset
                ? "Your password has changed and previous sessions have been revoked."
                : "Your private workspace is ready."}{" "}
              Store this code securely. You’ll need it if you forget your
              password; no reset email is sent.
            </p>
            <RecoveryCode value={code} />
            <label className="inline-checkbox">
              <input
                type="checkbox"
                checked={saved}
                onChange={(e) => setSaved(e.target.checked)}
              />
              I have saved my recovery code securely.
            </label>
            {feedback}
            <button
              className="button primary full-width"
              disabled={!saved || busy || !online}
              onClick={async () => {
                if (reset) {
                  window.location.replace(loginHref);
                  return;
                }
                setBusy(true);
                setErr("");
                try {
                  await enter(account);
                } catch (e) {
                  setErr((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? (
                <Busy label="Checking session…" />
              ) : (
                <>
                  {reset ? "Continue to sign in" : "Enter my workspace"}
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="auth-form">
            <span className="auth-portal-label">
              <i />
              {reset ? "ACCOUNT RECOVERY" : "WORKSPACE ACCESS"}
            </span>
            {!reset && (
              <nav className="auth-mode-tabs" aria-label="Account access">
                <Link
                  className={!signup ? "selected" : ""}
                  aria-current={!signup ? "page" : undefined}
                  href={loginHref}
                >
                  Sign in
                </Link>
                <Link
                  className={signup ? "selected" : ""}
                  aria-current={signup ? "page" : undefined}
                  href={"/signup" + destParam}
                >
                  Create account
                </Link>
              </nav>
            )}
            <h2>
              {signup
                ? "Create your workspace"
                : reset
                  ? "Recover your account"
                  : "Welcome back"}
            </h2>
            <p>
              {signup
                ? "Start with a free account. Choose the tools you want to use."
                : reset
                  ? "Use your saved recovery code to choose a new password."
                  : "Sign in to your business, learning, and personal workspace."}
            </p>

            {!reset && (
              <>
                <a
                  className="button secondary full-width google-auth-button"
                  href={"/api/auth/google?next=" + encodeURIComponent(destination)}
                >
                  <span className="google-g-mark" aria-hidden="true">G</span>
                  Continue with Google
                </a>
                <div className="auth-divider"><span>OR CONTINUE WITH EMAIL</span></div>
                {params.get("error") && (
                  <div className="form-error" role="alert">
                    {params.get("error") === "google_not_configured"
                      ? "Google sign-in is not configured yet. Use email and password or configure Google OAuth."
                      : "Google sign-in could not be completed. Please try again or use email and password."}
                  </div>
                )}
              </>
            )}
            <form className="form-stack" aria-busy={busy} onSubmit={submit}>
              {signup && (
                <label>
                  Full name
                  <input
                    name="name"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="Your full name"
                  />
                </label>
              )}
              <label>
                Email address
                <input
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  name="email"
                  required
                  maxLength={254}
                  placeholder="you@example.com"
                />
              </label>
              {reset && (
                <label>
                  Recovery code
                  <input
                    name="code"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={96}
                    required
                    placeholder="Your saved recovery code"
                  />
                  <small>Spaces and hyphens are accepted.</small>
                </label>
              )}
              <label>
                {reset ? "New password" : "Password"}
                <span className="password-input">
                  <input
                    type={show ? "text" : "password"}
                    aria-label={reset ? "New password" : "Password"}
                    name="password"
                    autoComplete={
                      signup || reset ? "new-password" : "current-password"
                    }
                    required
                    minLength={signup || reset ? 10 : 1}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      signup || reset
                        ? "At least 10 characters"
                        : "Enter your password"
                    }
                    aria-describedby={
                      signup || reset ? "password-rule" : undefined
                    }
                  />
                  <button
                    type="button"
                    aria-label={show ? "Hide password" : "Show password"}
                    aria-pressed={show}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
                {(signup || reset) && (
                  <small
                    id="password-rule"
                    className={password.length >= 10 ? "valid-password" : ""}
                  >
                    {password.length >= 10 ? (
                      <Check size={11} />
                    ) : (
                      <LockKeyhole size={11} />
                    )}{" "}
                    Use 10 or more characters. A passphrase works well.
                  </small>
                )}
              </label>
              {!signup && !reset && (
                <Link className="forgot-link" href={"/reset" + destParam}>
                  Forgot your password?
                </Link>
              )}
              {signup && (
                <>
                  <fieldset className="product-choices">
                    <legend>Start with these workspaces</legend>
                    <div>
                      {[
                        ["business", "Business OS"],
                        ["learning", "Academy"],
                        ["personal", "Personal AI"],
                      ].map(([id, label]) => (
                        <label key={id}>
                          <input
                            type="checkbox"
                            name="enabledProducts"
                            value={id}
                            defaultChecked={id === initialProduct}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                    <small>
                      Change your selection later in dashboard settings.
                    </small>
                  </fieldset>
                  <label className="inline-checkbox">
                    <input type="checkbox" required name="terms" />
                    <span>
                      I agree to the{" "}
                      <Link href="/terms" target="_blank">
                        Terms
                      </Link>{" "}
                      and{" "}
                      <Link href="/privacy" target="_blank">
                        Privacy Policy
                      </Link>
                      .
                    </span>
                  </label>
                </>
              )}
              {feedback}
              <button
                className="button primary full-width"
                disabled={busy || !online}
              >
                {busy ? (
                  <Busy
                    label={signup ? "Creating account…" : "Checking account…"}
                  />
                ) : (
                  <>
                    {signup
                      ? "Create account"
                      : reset
                        ? "Reset password"
                        : "Sign in"}
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </form>
            <div className="auth-switch">
              {signup
                ? "Already have an account?"
                : reset
                  ? "Remember your password?"
                  : "New to Nexora?"}{" "}
              <Link href={signup || reset ? loginHref : "/signup" + destParam}>
                {signup || reset ? "Sign in" : "Create an account"}
              </Link>
            </div>
            {embedded && !blocked && (
              <a
                className="embedded-open"
                href={"/" + mode + destParam}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={12} />
                Prefer a separate tab? Open Nexora
              </a>
            )}
          </div>
        )}
        <div className="auth-privacy">
          <ShieldCheck size={13} />
          Private by default. Yours by design.
        </div>
      </main>
    </div>
  );
}
