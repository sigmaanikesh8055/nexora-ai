"use client";
import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Users,
  MessageSquare,
  Sparkles,
  Database,
  RefreshCw,
  Pencil,
} from "lucide-react";
import { api, useWork } from "./provider";
import { Busy, PageHeading, Status } from "./ui";
import { ConfirmAction } from "./editor";
import { Metric } from "./business";
import { type Plan } from "@/lib/types";
type AdminData = {
  users: { id: string; email: string; role: string; createdAt: string }[];
  support: {
    id: string;
    subject: string;
    email: string;
    body: string;
    status: string;
  }[];
  usage: {
    mode: string;
    state: string;
    requests: number;
    input: string | null;
    output: string | null;
    unreported: number;
  }[];
  courses: {
    id: string;
    title: string;
    description: string;
    published: boolean;
  }[];
  plans: Plan[];
  subscriptions: { plan: string; count: number }[];
  health: string;
};
function AdminEdit({
  item,
  type,
  onSave,
}: {
  item: Plan | AdminData["courses"][number];
  type: "plan" | "course";
  onSave: () => Promise<void>;
}) {
  const { close } = useWork();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        try {
          await api(
            "/api/portal",
            type === "plan"
              ? {
                  action: "plan",
                  id: item.id,
                  monthly: Math.round(Number(f.get("monthly")) * 100),
                  limit: Number(f.get("limit")),
                }
              : {
                  action: "edit-course",
                  id: item.id,
                  title: f.get("title"),
                  description: f.get("description"),
                },
          );
          await onSave();
          close();
        } catch (e) {
          setErr((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {"monthly" in item ? (
        <>
          <label>
            Monthly price (₹ · paid billing unavailable)
            <input
              required
              type="number"
              step="0.01"
              min="-0.01"
              readOnly
              name="monthly"
              defaultValue={item.monthly / 100}
            />
          </label>
          <label>
            Monthly request limit
            <input
              required
              name="limit"
              type="number"
              min="1"
              max="1000000"
              defaultValue={item.limit}
            />
          </label>
        </>
      ) : (
        <>
          <label>
            Course title
            <input
              name="title"
              required
              maxLength={140}
              defaultValue={item.title}
            />
          </label>
          <label>
            Course description
            <textarea
              name="description"
              required
              minLength={10}
              maxLength={1500}
              rows={4}
              defaultValue={item.description}
            />
          </label>
        </>
      )}
      {err && <p className="form-error">{err}</p>}
      <button disabled={busy} className="button primary">
        {busy ? <Busy /> : "Save configuration"}
      </button>
    </form>
  );
}
export function AdminPanel() {
  const { open, notify } = useWork();
  const [data, setData] = useState<AdminData | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("Support");
  const load = async () => {
    const d = await api<AdminData>("/api/portal?view=admin");
    setData(d);
  };
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let mounted = true;
    api<AdminData>("/api/portal?view=admin")
      .then((result) => {
        if (mounted) setData(result);
      })
      .catch((error) => {
        if (mounted) setErr(error.message);
      });
    return () => {
      mounted = false;
    };
  }, [attempt]);
  if (err)
    return (
      <section className="page-state-card" role="alert">
        <span className="state-art">
          <ShieldCheck size={25} />
        </span>
        <div className="eyebrow">ADMINISTRATION</div>
        <h1>Unable to load administration</h1>
        <p>{err}</p>
        <div>
          <button
            className="button secondary"
            onClick={() => {
              setErr("");
              setAttempt((n) => n + 1);
            }}
          >
            <RefreshCw size={14} />
            Try again
          </button>
        </div>
      </section>
    );
  if (!data)
    return (
      <div className="loading-panel" role="status" aria-live="polite">
        <Busy label="Loading administration…" />
      </div>
    );
  const run = async (action: object, msg: string) => {
    await api("/api/portal", action);
    await load();
    notify(msg);
  };
  return (
    <div className="inner-page">
      <PageHeading
        eyebrow="RESTRICTED ACCESS"
        title="Administration"
        description="Manage platform content, real accounts, support, and usage."
        action={
          <button
            className="button secondary"
            onClick={() =>
              load()
                .then(() => notify("Platform data refreshed."))
                .catch((e) => notify(e.message, true))
            }
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        }
      />
      <div className="metrics-grid">
        <Metric
          label="Recent real accounts"
          value={String(data.users.length)}
          detail="Up to 200 most recent accounts"
          icon={Users}
        />
        <Metric
          label="Open requests"
          value={String(data.support.filter((s) => s.status === "Open").length)}
          detail="Latest 100 support tickets"
          icon={MessageSquare}
          color="amber"
        />
        <Metric
          label="Assistant requests"
          value={String(data.usage.reduce((n, u) => n + u.requests, 0))}
          detail="Requests sent to the configured AI provider"
          icon={Sparkles}
          color="blue"
        />
        <Metric
          label="Database"
          value={data.health}
          detail="Successful PostgreSQL query"
          icon={Database}
          color="green"
        />
      </div>
      <div className="product-tabs">
        {["Support", "Users", "Courses", "Plans", "AI usage"].map((t) => (
          <button
            key={t}
            className={t === tab ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>
            <ShieldCheck size={16} className="text-purple" />
            {tab} management
          </h2>
        </div>
        {tab === "Support" ? (
          <>
            {!data.support.length && (
              <p className="empty-copy">
                No support requests have been received.
              </p>
            )}
            {data.support.map((t) => (
              <div className="admin-row" key={t.id}>
                <div>
                  <strong>{t.subject}</strong>
                  <small>
                    {t.email} · {t.id.slice(0, 8)}
                  </small>
                  <p>{t.body}</p>
                </div>
                {t.status === "Open" ? (
                  <button
                    className="button secondary small"
                    onClick={() =>
                      run(
                        { action: "resolve", id: t.id },
                        "Ticket resolved.",
                      ).catch((e) => notify(e.message, true))
                    }
                  >
                    Resolve
                  </button>
                ) : (
                  <Status tone="green">Resolved</Status>
                )}
              </div>
            ))}
          </>
        ) : tab === "Users" ? (
          data.users.map((u) => (
            <div className="admin-row" key={u.id}>
              <div>
                <strong>{u.email}</strong>
                <small>
                  {u.role} · Joined {new Date(u.createdAt).toLocaleDateString()}
                </small>
              </div>
              <button
                className="button secondary small"
                onClick={() =>
                  open(
                    "Revoke active sessions?",
                    <ConfirmAction
                      danger
                      label="Sign out user"
                      description={`Sign ${u.email} out of all sessions? They can sign in again with their password.`}
                      run={() =>
                        run({ action: "revoke", id: u.id }, "Sessions revoked.")
                      }
                    />,
                  )
                }
              >
                Revoke sessions
              </button>
            </div>
          ))
        ) : tab === "Courses" ? (
          data.courses.map((c) => (
            <div className="admin-row" key={c.id}>
              <div>
                <strong>{c.title}</strong>
                <small>{c.published ? "Published" : "Unpublished"}</small>
              </div>
              <button
                className="icon-button"
                aria-label={"Edit " + c.title}
                onClick={() =>
                  open(
                    "Edit course content",
                    <AdminEdit item={c} type="course" onSave={load} />,
                  )
                }
              >
                <Pencil size={14} />
              </button>
              <button
                className="button secondary small"
                onClick={() =>
                  run(
                    { action: "publish", id: c.id, published: !c.published },
                    "Publication status updated.",
                  ).catch((e) => notify(e.message, true))
                }
              >
                {c.published ? "Unpublish" : "Publish"}
              </button>
            </div>
          ))
        ) : tab === "Plans" ? (
          data.plans.map((p) => (
            <div className="admin-row" key={p.id}>
              <div>
                <strong>{p.title}</strong>
                <small>
                  {p.limit} monthly requests ·{" "}
                  {data.subscriptions.find((s) => s.plan === p.id)?.count || 0}{" "}
                  real subscribers
                </small>
              </div>
              <button
                className="button secondary small"
                onClick={() =>
                  open(
                    "Configure " + p.title + " plan",
                    <AdminEdit item={p} type="plan" onSave={load} />,
                  )
                }
              >
                Configure
              </button>
            </div>
          ))
        ) : (
          <>
            {!data.usage.length && (
              <p className="empty-copy">
                No assistant requests have been recorded.
              </p>
            )}
            {data.usage.map((u) => (
              <div className="admin-row" key={u.mode + u.state}>
                <div>
                  <strong>AI requests · {u.state}</strong>
                  <small>
                    {u.requests} requests · {u.input ?? "Unknown"} reported
                    input tokens · {u.output ?? "Unknown"} reported output
                    tokens
                    {u.unreported > 0
                      ? ` · ${u.unreported} requests with unavailable or legacy metering`
                      : ""}
                  </small>
                </div>
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
