/** Shared, serializable contracts. No provider credentials or database access belong here. */
export const intelligenceScopes = ["business", "personal", "learning"] as const;
export type IntelligenceScope = (typeof intelligenceScopes)[number];
export const periodPresets = ["month", "week", "30days", "last-month"] as const;
export type PeriodPreset = (typeof periodPresets)[number];
export type ActionIntent = "answer" | "task" | "report";
export type ReportingWindow = {
  start: string;
  end: string;
  previousStart: string;
  previousEnd: string;
  days: number;
  label: string;
  timezone?: string;
};
export type EvidenceFact = {
  id: string;
  label: string;
  value: string;
  unit: "INR" | "count" | "percent" | "text" | "date";
  basis: "Recorded" | "Calculated";
  source: string;
  href: string;
  calculation: string;
  coverage: string;
  recordCount: number;
  recordIds?: string[];
};
export type EvidencePack = {
  selection?: { projectId?: string; lessonId?: string };
  scope: IntelligenceScope;
  workspace: string;
  asOf: string;
  period: ReportingWindow;
  shared: boolean;
  facts: EvidenceFact[];
  limitations: string[];
};
export type AnswerBlock = {
  kind: "answer" | "finding" | "interpretation" | "suggestion" | "estimate";
  text: string;
  refs: string[];
  assumption: string | null;
};
export type ActionDraft = {
  kind: "task" | "report";
  title: string;
  body: string;
  date: string;
};
export type TurnDetails = {
  messageId: string;
  provider: string;
  model: string;
  snapshot: EvidencePack;
  blocks: AnswerBlock[];
  draft: ActionDraft | null;
  reviewKey: string | null;
  approval: "none" | "pending" | "confirmed" | "dismissed";
  resultId: string | null;
  expiresAt: string | null;
};
export const scopeNames: Record<IntelligenceScope, string> = {
  business: "Business OS",
  learning: "Learning Academy",
  personal: "Personal workspace",
};
export const periodNames: Record<PeriodPreset, string> = {
  month: "Month to date",
  week: "Last 7 days",
  "30days": "Last 30 days",
  "last-month": "Last calendar month",
};
export function resolveWindow(
  preset: PeriodPreset,
  at = new Date(),
): ReportingWindow {
  const today = at.toISOString().slice(0, 10);
  const offset = (date: string, n: number) => {
    const d = new Date(date + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  let end = today,
    start = today.slice(0, 7) + "-01";
  if (preset === "week" || preset === "30days")
    start = offset(today, preset === "week" ? -6 : -29);
  if (preset === "last-month") {
    end = offset(start, -1);
    start = end.slice(0, 7) + "-01";
  }
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  return {
    start,
    end,
    previousStart: offset(start, -days),
    previousEnd: offset(start, -1),
    days,
    label: periodNames[preset],
  };
}
/** SQL aggregates are numeric strings; keep currency arithmetic exact through formatting. */
export function formatPaise(value: string | bigint): string {
  const n = BigInt(value);
  const a = n < BigInt(0) ? -n : n;
  const fraction = (a % BigInt(100)).toString().padStart(2, "0");
  return (
    (n < BigInt(0) ? "−" : "") +
    "₹" +
    (a / BigInt(100)).toLocaleString("en-IN") +
    (fraction === "00" ? "" : "." + fraction)
  );
}
export function percentChange(now: bigint, previous: bigint): string | null {
  if (previous === BigInt(0)) return null;
  const delta = now - previous;
  const abs = delta < BigInt(0) ? -delta : delta;
  const tenths = (abs * BigInt(1000) + previous / BigInt(2)) / previous;
  return (
    (delta < BigInt(0) ? "−" : "") +
    (tenths / BigInt(10)).toString() +
    "." +
    (tenths % BigInt(10)).toString() +
    "%"
  );
}
export function evidenceText(pack: EvidencePack, ids?: string[]) {
  const facts = ids ? pack.facts.filter((f) => ids.includes(f.id)) : pack.facts;
  return [
    `${scopeNames[pack.scope]} · ${pack.period.label}`,
    `Snapshot: ${pack.asOf} (UTC)`,
    ...facts.map(
      (f) =>
        `[${f.id}] ${f.label}: ${f.value}\n${f.calculation}\nSource: ${f.source} · ${f.coverage}`,
    ),
  ].join("\n\n");
}
