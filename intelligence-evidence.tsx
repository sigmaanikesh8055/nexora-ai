"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Database,
  ChevronDown,
  ArrowUpRight,
  ShieldCheck,
  LockKeyhole,
  Calculator,
  FileText,
  ListChecks,
  Check,
  CheckCheck,
} from "lucide-react";
import { api, useWork } from "./provider";
import { Busy, Status, Toggle } from "./ui";
import {
  scopeNames,
  periodPresets,
  periodNames,
  type TurnDetails,
  type EvidencePack,
  type IntelligenceScope,
  type PeriodPreset,
} from "@/lib/intelligence";
export function SourceList({ snapshot }: { snapshot: EvidencePack }) {
  return (
    <div className="evidence-list">
      {snapshot.facts.length ? (
        snapshot.facts.map((f) => (
          <article className="evidence-fact" key={f.id}>
            <div>
              <span className="evidence-id">{f.id}</span>
              <Status tone={f.basis === "Recorded" ? "blue" : "green"}>
                {f.basis}
              </Status>
            </div>
            <h3>
              {f.label}
              <strong>{f.value}</strong>
            </h3>
            <p>
              <Calculator size={12} />
              {f.calculation}
            </p>
            <small>
              {f.coverage} · {f.recordCount} source{" "}
              {f.recordCount === 1 ? "record" : "records"}
            </small>
            <Link className="text-link" href={f.href}>
              {f.source}
              <ArrowUpRight size={12} />
            </Link>
          </article>
        ))
      ) : (
        <p className="field-hint">
          No workspace facts were cited in this response.
        </p>
      )}
    </div>
  );
}
export function EvidenceInspector({
  scope: initial,
  period: initialPeriod,
  projectId,
  lessonId,
  lockSelection = false,
}: {
  scope: IntelligenceScope;
  period: PeriodPreset;
  projectId?: string;
  lessonId?: string;
  lockSelection?: boolean;
}) {
  const { data, mutate, notify } = useWork();
  const [scope, setScope] = useState(initial);
  const [period, setPeriod] = useState(initialPeriod);
  const [pack, setPack] = useState<EvidencePack | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState("");
  const key = [scope, period, projectId, lessonId, retry].join(":");
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ scope, period });
    if (projectId && scope === "personal") query.set("projectId", projectId);
    if (lessonId && scope === "learning") query.set("lessonId", lessonId);
    fetch("/api/intelligence?" + query, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        const v = await r.json();
        if (!r.ok) throw new Error(v.error || "Could not read sources.");
        if (!controller.signal.aborted) {
          setPack(v.snapshot);
          setLoaded(key);
          setError("");
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          setLoaded(key);
        }
      });
    return () => controller.abort();
  }, [key, scope, period, projectId, lessonId]);
  return (
    <div className="evidence-inspector">
      <div className="intel-disclosure">
        <ShieldCheck size={17} />
        <p>
          This is a <strong>local evidence preview</strong>. Opening it does not
          contact an AI provider or consume an AI request.
        </p>
      </div>
      <div className="evidence-controls">
        <label>
          Workspace
          <select
            className="field-input"
            disabled={lockSelection}
            value={scope}
            onChange={(e) => setScope(e.target.value as IntelligenceScope)}
          >
            {Object.entries(scopeNames).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ledger window
          <select
            className="field-input"
            value={period}
            disabled={lockSelection || scope !== "business"}
            onChange={(e) => setPeriod(e.target.value as PeriodPreset)}
          >
            {periodPresets.map((p) => (
              <option key={p} value={p}>
                {periodNames[p]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="intel-sharing" disabled={busy}>
        <Toggle
          checked={data.profile.prefs.aiContext}
          label="Permit workspace context in AI requests"
          description="When you send a message, include the selected scope’s evidence and your approved memory. This account preference applies to future requests; inspecting records alone never sends them."
          onChange={async (value) => {
            setBusy(true);
            try {
              await mutate(
                { action: "preferences", prefs: { aiContext: value } },
                value
                  ? "Context sharing enabled."
                  : "Context sharing disabled.",
              );
            } catch (e) {
              notify((e as Error).message, true);
            } finally {
              setBusy(false);
            }
          }}
        />
      </fieldset>
      {loaded !== key ? (
        <div role="status" className="loading-panel">
          <Busy label="Reading your records…" />
        </div>
      ) : error ? (
        <div className="intel-disclosure error" role="alert">
          <p>{error}</p>
          <button className="text-link" onClick={() => setRetry((r) => r + 1)}>
            Retry
          </button>
        </div>
      ) : (
        pack && (
          <>
            <div className="evidence-caption">
              <span className="eyebrow">SOURCE SNAPSHOT</span>
              <span>
                {pack.facts.length} facts ·{" "}
                {new Date(pack.asOf).toLocaleTimeString("en-GB", {
                  timeZone: "UTC",
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                UTC
              </span>
            </div>
            {pack.scope === "business" && (
              <div className="evidence-period">
                <strong>
                  {pack.period.start} → {pack.period.end}
                </strong>
                <small>
                  Compared with {pack.period.previousStart} →{" "}
                  {pack.period.previousEnd}, UTC.
                </small>
              </div>
            )}
            <SourceList snapshot={pack} />
            {pack.limitations.map((t) => (
              <p className="evidence-limitation" key={t}>
                {t}
              </p>
            ))}
          </>
        )
      )}
    </div>
  );
}
function ReviewDraft({
  detail,
  onChange,
}: {
  detail: TurnDetails;
  onChange: (d: TurnDetails) => void;
}) {
  const { close, notify, refresh } = useWork();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const draft = detail.draft!;
  return (
    <div className="draft-review">
      <div className="intel-disclosure">
        <LockKeyhole size={16} />
        <p>
          Nothing has been created. Confirming saves{" "}
          <strong>one {draft.kind === "task" ? "task" : "report note"}</strong>{" "}
          to your private workspace. No financial records or external services
          will be changed.
        </p>
      </div>
      <div className="draft-destination">
        <span className="eyebrow">DESTINATION</span>
        <strong>
          {draft.kind === "task"
            ? "Tasks & Notes / My tasks"
            : "Tasks & Notes / Notes"}
        </strong>
      </div>
      <div className="draft-paper">
        <Status tone="purple">AI draft · review required</Status>
        <h3>{draft.title}</h3>
        <small>
          {draft.kind === "task" ? "Due date" : "Report date"}: {draft.date}
        </small>
        <p>{draft.body}</p>
      </div>
      <p className="field-hint">
        Evidence captured{" "}
        {new Date(detail.snapshot.asOf).toLocaleString("en-GB", {
          timeZone: "UTC",
        })}{" "}
        UTC. Approval is valid for one hour.
      </p>
      {err && (
        <div className="form-error" role="alert">
          {err}
        </div>
      )}
      <div className="form-actions">
        <button className="button secondary" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button
          className="button primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr("");
            try {
              const r = await api<{
                detail: TurnDetails;
                alreadyApplied: boolean;
              }>("/api/intelligence", {
                messageId: detail.messageId,
                reviewKey: detail.reviewKey,
                decision: "confirm",
                confirmed: true,
              });
              onChange(r.detail);
              close();
              notify(
                r.alreadyApplied
                  ? "Already saved. No duplicate was created."
                  : draft.kind === "task"
                    ? "Task created."
                    : "Report saved to Notes.",
              );
              await refresh().catch(() =>
                notify(
                  "Saved successfully. Refresh the workspace to see the new record.",
                ),
              );
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? (
            <Busy />
          ) : (
            <>
              <Check size={14} />
              {draft.kind === "task"
                ? "Confirm & create task"
                : "Confirm & save report"}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
export function AnswerReceipt({
  detail,
  onChange,
}: {
  detail: TurnDetails;
  onChange: (d: TurnDetails) => void;
}) {
  const { open, notify } = useWork();
  const [busy, setBusy] = useState(false);
  const { snapshot, draft } = detail;
  const [expired, setExpired] = useState(
    () => !!detail.expiresAt && Date.parse(detail.expiresAt) <= Date.now(),
  );
  useEffect(() => {
    if (!detail.expiresAt || detail.approval !== "pending") return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(detail.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [detail.expiresAt, detail.approval]);
  return (
    <div className="answer-receipt">
      <div className="answer-sections">
        {detail.blocks.map((b, i) => (
          <div key={i} className={"answer-section " + b.kind}>
            {b.kind !== "answer" && (
              <span className="block-kind">
                {b.kind === "finding"
                  ? "Sourced finding"
                  : b.kind === "estimate"
                    ? "Estimate · not a recorded fact"
                    : b.kind === "suggestion"
                      ? "Suggested next step"
                      : "Interpretation"}
              </span>
            )}
            <p>{b.text}</p>
            {b.assumption && <small>Assumption: {b.assumption}</small>}
            {b.refs.length > 0 && (
              <div className="inline-citations">
                {b.refs.map((ref) => (
                  <button
                    key={ref}
                    className="citation"
                    onClick={() =>
                      open(
                        "Calculation receipt",
                        <SourceList
                          snapshot={{
                            ...snapshot,
                            facts: snapshot.facts.filter((f) => f.id === ref),
                          }}
                        />,
                      )
                    }
                  >
                    <Database size={10} />
                    {snapshot.facts.find((f) => f.id === ref)?.label || ref}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {snapshot.facts.length > 0 && (
        <details className="source-receipt">
          <summary>
            <Calculator size={14} />
            <strong>Sources & calculations</strong>
            <span>{snapshot.facts.length}</span>
            <ChevronDown size={12} />
          </summary>
          <p className="field-hint">
            Saved snapshot ·{" "}
            {new Date(snapshot.asOf).toLocaleString("en-GB", {
              timeZone: "UTC",
            })}{" "}
            UTC. Links open the current records.
          </p>
          <SourceList snapshot={snapshot} />
        </details>
      )}
      {draft && (
        <div className={"proposed-action " + detail.approval}>
          <div className="proposal-top">
            <span className="icon-tile purple">
              {draft.kind === "task" ? (
                <ListChecks size={17} />
              ) : (
                <FileText size={17} />
              )}
            </span>
            <div>
              <small>
                {detail.approval === "pending"
                  ? "PROPOSED ACTION"
                  : detail.approval.toUpperCase()}
              </small>
              <h4>{draft.title}</h4>
            </div>
          </div>
          {detail.approval === "pending" && !expired ? (
            <div className="proposal-controls">
              <button
                className="button primary small"
                onClick={() =>
                  open(
                    draft.kind === "task"
                      ? "Review task draft"
                      : "Review report draft",
                    <ReviewDraft detail={detail} onChange={onChange} />,
                    true,
                  )
                }
              >
                Review draft
                <ArrowUpRight size={12} />
              </button>
              <button
                className="text-link"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await api<{ detail: TurnDetails }>(
                      "/api/intelligence",
                      {
                        messageId: detail.messageId,
                        reviewKey: detail.reviewKey,
                        decision: "dismiss",
                        confirmed: false,
                      },
                    );
                    onChange(r.detail);
                    notify("Draft dismissed. Nothing was created.");
                  } catch (e) {
                    notify((e as Error).message, true);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Dismiss
              </button>
              <small>Not yet saved</small>
            </div>
          ) : detail.approval === "confirmed" ? (
            <Link
              className="text-link"
              href={draft.kind === "task" ? "/tasks" : "/notes"}
            >
              <CheckCheck size={13} />
              Saved · Open {draft.kind === "task" ? "tasks" : "notes"}
              <ArrowUpRight size={12} />
            </Link>
          ) : (
            <p className="field-hint">
              {expired && detail.approval === "pending"
                ? "This approval has expired. Request a fresh draft."
                : "Dismissed. No record was created."}
            </p>
          )}
        </div>
      )}
      <div className="answer-origin">
        {detail.provider} · {detail.model} <i /> {scopeNames[snapshot.scope]}
      </div>
    </div>
  );
}
