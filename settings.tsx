"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  UserRound,
  Layers3,
  Sun,
  Moon,
  Save,
  SlidersHorizontal,
  ShieldCheck,
  BrainCircuit,
  Download,
  Trash2,
  ArrowUpRight,
  Gem,
  Check,
  LockKeyhole,
  CreditCard,
  Sparkles,
  Mail,
  LogOut,
  ArrowRight,
} from "lucide-react";
import { api, useWork } from "./provider";
import { Busy, PageHeading, ProgressBar, Status, Toggle } from "./ui";
import { Avatar } from "./shell";
import { RecoverySettings } from "./recovery";
import { Customize } from "./editor";
import { money, type Plan } from "@/lib/types";
function DeleteAccount() {
  const { data } = useWork();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        const f = new FormData(e.currentTarget);
        try {
          await api("/api/account", {
            action: "delete",
            confirmation: f.get("confirmation"),
            password: f.get("password") || "",
          });
          window.location.replace("/login?deleted=1");
        } catch (e) {
          setErr((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="dialog-copy">
        This permanently deletes your account, business records, notes, courses
        progress, shared posts, and conversations. Export a copy before
        continuing.
      </p>
      <label>
        Current password
        <input
          type="password"
          name="password"
          required
          autoComplete="current-password"
        />
      </label>
      <label>
        Type DELETE to confirm
        <input
          name="confirmation"
          pattern="DELETE"
          autoComplete="off"
          required
          placeholder="DELETE"
        />
      </label>
      {err && <div className="form-error">{err}</div>}
      <button className="button danger" disabled={busy}>
        {busy ? (
          <Busy label="Deleting…" />
        ) : (
          <>
            <Trash2 size={14} />
            Delete my account permanently
          </>
        )}
      </button>
    </form>
  );
}
export function Settings() {
  const { data, mutate, open } = useWork();
  const [tab, setTab] = useState("Preferences");
  const [prefs, setPrefs] = useState(data.profile.prefs);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await mutate(
        {
          action: "preferences",
          prefs:
            tab === "Personal memory"
              ? { memory: prefs.memory, aiContext: prefs.aiContext }
              : { theme: prefs.theme, goal: prefs.goal, level: prefs.level },
        },
        "Workspace preferences saved.",
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="inner-page settings-page">
      <PageHeading
        eyebrow="YOUR WORKSPACE"
        title="Settings"
        description="Make Nexora feel like your workspace, on your terms."
      />
      <div className="product-tabs">
        {["Preferences", "Personal memory", "Data & privacy"].map((t) => (
          <button
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
            key={t}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Data & privacy" ? (
        <>
          <section className="panel settings-block">
            <div className="panel-heading">
              <h2>
                <ShieldCheck size={17} className="text-green" />
                Your data belongs to you
              </h2>
            </div>
            <p>
              Your business records, messages, tasks, and learning submissions
              are private to this account. Community posts are shared only after
              you confirm publication.
            </p>
            <div className="settings-row">
              <div>
                <strong>Export workspace data</strong>
                <small>
                  Download a JSON archive of your records and conversations.
                </small>
              </div>
              <a
                className="button secondary"
                href="/api/portal?view=export"
                download
              >
                <Download size={14} />
                Export data
              </a>
            </div>
            <div className="settings-row">
              <div>
                <strong>Privacy policy</strong>
                <small>Read how your workspace information is processed.</small>
              </div>
              <Link className="text-link" href="/privacy">
                Read policy
                <ArrowUpRight size={13} />
              </Link>
            </div>
          </section>
          <section className="panel settings-block danger-zone">
            <h2>Delete account</h2>
            <p>
              Permanently remove your account and its records. This cannot be
              undone.
            </p>
            <button
              className="button danger"
              onClick={() => open("Delete your account?", <DeleteAccount />)}
            >
              <Trash2 size={14} />
              Delete account
            </button>
          </section>
        </>
      ) : (
        <form className="form-stack" onSubmit={save}>
          {tab === "Preferences" ? (
            <>
              <section className="panel settings-block">
                <h2>Appearance</h2>
                <p>Choose the theme for your entire workspace.</p>
                <div className="theme-options">
                  {(["dark", "light"] as const).map((t) => (
                    <button
                      type="button"
                      className={
                        "theme-option " +
                        t +
                        " " +
                        (prefs.theme === t ? "selected" : "")
                      }
                      key={t}
                      onClick={() => setPrefs({ ...prefs, theme: t })}
                    >
                      <span className="theme-preview">
                        <i />
                        <b />
                        <b />
                      </span>
                      <span>
                        {t === "dark" ? <Moon size={14} /> : <Sun size={14} />}{" "}
                        {t === "dark" ? "Dark" : "Light"} theme
                        {prefs.theme === t && <Check size={13} />}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
              <section className="panel settings-block">
                <h2>Learning preferences</h2>
                <p>Use a practical learning goal that fits your day.</p>
                <div className="form-grid">
                  <label>
                    Daily lesson goal
                    <input
                      type="number"
                      min={1}
                      max={10}
                      required
                      value={prefs.goal}
                      onChange={(e) =>
                        setPrefs({ ...prefs, goal: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Explanation level
                    <select
                      value={prefs.level}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          level: e.target.value as typeof prefs.level,
                        })
                      }
                    >
                      <option>Beginner</option>
                      <option>Intermediate</option>
                      <option>Advanced</option>
                    </select>
                  </label>
                </div>
              </section>
              <section className="panel settings-block">
                <h2>Dashboard layout</h2>
                <p>
                  Show only the workspaces and widgets that are useful to you.
                </p>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => open("Customize dashboard", <Customize />)}
                >
                  <SlidersHorizontal size={14} />
                  Customize dashboard
                </button>
              </section>
            </>
          ) : (
            <section className="panel settings-block">
              <h2>
                <BrainCircuit size={18} className="text-purple" />
                Personal memory
              </h2>
              <p>
                Only preferences you explicitly save here are kept as assistant
                memory. Clear the text and save to forget them.
              </p>
              <label>
                Approved preferences
                <textarea
                  rows={6}
                  maxLength={3000}
                  value={prefs.memory}
                  onChange={(e) =>
                    setPrefs({ ...prefs, memory: e.target.value })
                  }
                  placeholder="For example: I prefer concise explanations and learn best through practical examples."
                />
              </label>
              <Toggle
                label="Allow workspace context for live AI"
                description="Share evidence from your selected workspace scope and approved preferences with the configured provider. Off by default. Turning this off prevents linked history from being resent; it does not erase existing transcripts."
                checked={prefs.aiContext}
                onChange={(v) => setPrefs({ ...prefs, aiContext: v })}
              />
              <p className="field-hint">
                Workspace reports use your saved records. Live chat prompts and
                explicitly attached documents are sent to the provider, even
                when workspace context is off.
              </p>
            </section>
          )}
          {err && <div className="form-error">{err}</div>}
          <div className="form-actions">
            <button className="button primary" disabled={busy}>
              {busy ? (
                <Busy />
              ) : (
                <>
                  <Save size={14} />
                  Save preferences
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
export function ProfilePage() {
  const { data, mutate, notify, open } = useWork();
  const p = data.profile;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="inner-page settings-page">
      <PageHeading
        eyebrow="ACCOUNT"
        title="My profile"
        description="Manage your identity across your connected workspaces."
      />
      <section className="panel">
        <div className="profile-intro">
          <Avatar size={60} />
          <div>
            <h2>{p.name}</h2>
            <p>{p.email}</p>
          </div>
          <Status>
            {p.role === "admin" ? "Administrator" : "Personal account"}
          </Status>
        </div>
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setErr("");
            const f = new FormData(e.currentTarget);
            try {
              await mutate(
                {
                  action: "profile",
                  name: f.get("name"),
                  profession: f.get("profession"),
                  organization: f.get("organization"),
                },
                "Profile updated.",
              );
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="form-grid">
            <label>
              Full name
              <input
                name="name"
                defaultValue={p.name}
                minLength={2}
                maxLength={80}
                required
              />
            </label>
            <label>
              Occupation
              <input
                name="profession"
                maxLength={120}
                defaultValue={p.profession}
                placeholder="What do you do?"
              />
            </label>
          </div>
          <label>
            Workspace name
            <input
              required
              name="organization"
              maxLength={80}
              defaultValue={p.organization}
            />
          </label>
          <label>
            Sign-in email
            <input disabled value={p.email} />
          </label>
          {err && <div className="form-error">{err}</div>}
          <div className="form-actions">
            <button className="button primary" disabled={busy}>
              {busy ? (
                <Busy />
              ) : (
                <>
                  <Save size={14} />
                  Save profile
                </>
              )}
            </button>
          </div>
        </form>
      </section>
      <section className="panel settings-block">
        <h2>
          <ShieldCheck size={17} className="text-green" />
          Account recovery
        </h2>
        <p>
          Lost your saved recovery code? Confirm your password to replace it. No
          email delivery is required.
        </p>
        <button
          className="button secondary"
          onClick={() => open("Replace recovery code", <RecoverySettings />)}
        >
          Replace recovery code
        </button>
      </section>
      <button
        className="button secondary align-start"
        onClick={() =>
          api("/api/account", { action: "logout" })
            .then(() => window.location.replace("/login"))
            .catch((e) => notify(e.message, true))
        }
      >
        <LogOut size={14} />
        Sign out
      </button>
    </div>
  );
}
export function PlanCards({
  plans,
  current,
  publicPage = false,
}: {
  plans: Plan[];
  current?: string;
  publicPage?: boolean;
}) {
  return (
    <div className="available-plans">
      {plans
        .filter((p) => p.id === "free" || p.id === current)
        .map((p) => (
          <section className="panel access-plan" key={p.id}>
            <div className="access-plan-main">
              <span className="icon-tile purple">
                <Layers3 size={19} />
              </span>
              <div className="eyebrow">AVAILABLE PLAN</div>
              <h2>{p.title} workspace</h2>
              <div className="plan-price">
                {money(p.monthly)}
                <span>/ month</span>
              </div>
              <p>One private account for your daily work.</p>
            </div>
            <div className="access-plan-includes">
              <h3>Included in your workspace</h3>
              {[
                "Inventory, sales, expenses, and customers",
                "Published courses and practical assessments",
                "Tasks, notes, projects, and research",
                "Workspace export and account controls",
              ].map((item) => (
                <p key={item}>
                  <Check size={14} />
                  {item}
                </p>
              ))}
              <small>
                Live AI requires a configured provider. No payment method is
                collected.
              </small>
              {p.id === current ? (
                <Status tone="green">Current plan</Status>
              ) : (
                <Link href="/signup" className="button primary">
                  Create your workspace
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </section>
        ))}
    </div>
  );
}
export function Billing() {
  const { data } = useWork();
  const plan = data.plans.find((p) => p.id === data.profile.plan)!;
  return (
    <div className="inner-page">
      <PageHeading
        eyebrow="ACCOUNT"
        title="Subscription & billing"
        description="Understand your plan and keep track of your workspace usage."
      />
      <div className="two-column">
        <section className="panel billing-summary">
          <div className="panel-heading">
            <h2>
              <Gem size={17} className="text-purple" />
              Current subscription
            </h2>
            <Status tone="green">Active</Status>
          </div>
          <h3>{plan.title} plan</h3>
          <p>
            {plan.monthly === 0
              ? "No payment method required."
              : money(plan.monthly) + " per month"}
          </p>
        </section>
        <section className="panel billing-summary">
          <div className="panel-heading">
            <h2>
              <Sparkles size={17} className="text-purple" />
              Monthly AI usage
            </h2>
          </div>
          <h3>
            {data.usage}
            <span> / {plan.limit} requests</span>
          </h3>
          <ProgressBar value={(data.usage / plan.limit) * 100} />
          <p>Resets at the start of each calendar month (UTC).</p>
        </section>
      </div>
      <div className="inline-notice">
        <LockKeyhole size={16} />
        <p>
          Paid checkout is not enabled. No payment method is stored and no
          charges are made.
        </p>
      </div>
      <div className="section-heading">
        <h2>Workspace plans</h2>
      </div>
      <PlanCards plans={data.plans} current={data.profile.plan} />
    </div>
  );
}
