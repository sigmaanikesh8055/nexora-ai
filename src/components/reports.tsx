"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ChartNoAxesCombined,
  ListChecks,
  BookOpen,
  FileText,
  Download,
  NotebookPen,
  RefreshCw,
  FolderOpen,
  ArrowUpRight,
  Database,
  Plug,
  Upload,
  Check,
  CalendarDays,
  ShieldCheck,
  Search,
} from "lucide-react";
import { useWork } from "./provider";
import { PageHeading, Status, Busy, Empty } from "./ui";
import { useEditor } from "./editor";
import { day, dateLabel, money, progress } from "@/lib/types";
import { indiaDate, saleEvents, periodFinancials } from "@/lib/business";
const tools = [
  { id: "tasks", label: "Daily planner", icon: ListChecks },
  { id: "business", label: "Business ledger", icon: ChartNoAxesCombined },
  { id: "learning", label: "Learning progress", icon: BookOpen },
  { id: "document", label: "Document reader", icon: FileText },
];
export function WorkspaceReports({
  assistant = false,
}: {
  assistant?: boolean;
}) {
  const { data, refresh, notify } = useWork();
  const edit = useEditor();
  const params = useSearchParams();
  const requested =
    params.get("view") || params.get("tool") || params.get("scope");
  const [active, setActive] = useState(
    tools.some((t) => t.id === requested) ? requested! : "tasks",
  );
  const [range, setRange] = useState("month");
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState<{ name: string; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [err, setErr] = useState("");
  const today = active === "business" ? indiaDate() : day();
  const start =
    range === "month"
      ? today.slice(0, 7) + "-01"
      : (active === "business" ? indiaDate : day)(range === "week" ? -6 : -29);
  const rows = data.entries.filter((e) => e.date >= start && e.date <= today);
  const sales = rows.filter((e) => e.kind === "sale");
  const costs = rows.filter((e) => e.kind === "expense");
  const total = (entries: typeof rows) =>
    entries.reduce((n, e) => n + e.amount, 0);
  const ledger = periodFinancials(
    saleEvents(data.entries, data.reversals),
    data.entries.filter((e) => e.kind === "expense"),
    start,
    today,
  );
  const todo = data.entries
    .filter((e) => e.kind === "task" && e.status !== "Done")
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
    );
  const courses = data.enrollments
    .map((e) => ({ e, c: data.courses.find((c) => c.id === e.courseId) }))
    .filter((v) => v.c);
  const title = tools.find((t) => t.id === active)!.label;
  const source =
    active === "tasks"
      ? "Tasks & Notes → Tasks"
      : active === "business"
        ? "Business OS → Sales and Expenses"
        : active === "learning"
          ? "Academy → My learning"
          : doc?.name || "No document selected";
  const lines =
    doc?.text
      .split(/\r?\n/)
      .map((text, i) => ({ text, line: i + 1 }))
      .filter(
        (l) =>
          l.text.trim() &&
          l.text.toLowerCase().includes(query.trim().toLowerCase()),
      ) || [];
  const report =
    active === "tasks"
      ? todo
          .map((t) => `• ${t.title} — due ${t.date} · ${t.category}`)
          .join("\n")
      : active === "business"
        ? `Period: ${start} through ${today} (IST)\nRecorded sales: ${ledger.saleCount}\nGross sales: ${money(ledger.grossSales)}\nSales credits: ${money(ledger.credits)}\nNet sales: ${money(ledger.netSales)}\nCOGS: ${ledger.cogs === null ? "Unavailable (costs missing)" : money(ledger.cogs)}\nGross profit: ${ledger.grossProfit === null ? "Unavailable (costs missing)" : money(ledger.grossProfit)}\nOperating expenses: ${money(ledger.expenses)}\n\nGross profit = net sales less original cost of goods sold, net of returned units. Inventory purchases are not operating expenses.`
        : active === "learning"
          ? courses
              .map(({ c, e }) =>
                c
                  ? `${c.title}: ${e.completed.length} of ${c.lessons.length} checks completed (${progress(e, c)}%).`
                  : "",
              )
              .join("\n")
          : lines.map((l) => `${l.line}: ${l.text}`).join("\n");
  const hasRecords =
    active === "tasks"
      ? todo.length > 0
      : active === "business"
        ? ledger.saleCount + ledger.creditCount + ledger.expenseCount > 0
        : active === "learning"
          ? courses.length > 0
          : !!doc && lines.length > 0;
  const output = `${title}\nAs of ${today} (${active === "business" ? "IST" : "UTC"})\nSource: ${source}\n\n${report}`;
  const save = () =>
    edit("note", undefined, {
      title: `${title} · ${today}`,
      body:
        output.length <= 50000
          ? output
          : output.slice(0, 49912) +
            "\n[Excerpt limited to the note size limit.]",
      category: "Workspace reports",
    });
  const download = () => {
    const url = URL.createObjectURL(
      new Blob([output], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "nexora-" + active + "-" + today + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  return (
    <div className="inner-page report-page">
      <PageHeading
        eyebrow="WORKSPACE TOOLS"
        title="Workspace reports"
        description="Read, calculate, and organize information from your own records."
        action={
          <button
            className="button secondary small"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await refresh();
                notify("Workspace records refreshed.");
              } catch (e) {
                notify((e as Error).message, true);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? (
              <Busy label="Refreshing…" />
            ) : (
              <>
                <RefreshCw size={14} />
                Refresh records
              </>
            )}
          </button>
        }
      />
      {assistant && !data.liveAI && (
        <div className="provider-note">
          <span className="icon-tile purple">
            <Plug size={17} />
          </span>
          <div>
            <strong>AI chat is not configured</strong>
            <p>
              No message has been sent to an AI provider. The tools below use
              saved records or the document you select; they do not generate AI
              responses.
            </p>
          </div>
        </div>
      )}
      <div className="report-tabs" aria-label="Report types">
        {tools.map((t) => (
          <button
            className={active === t.id ? "selected" : ""}
            key={t.id}
            onClick={() => {
              setActive(t.id);
              setErr("");
            }}
          >
            <t.icon size={18} />
            {t.label}
          </button>
        ))}
      </div>
      <section className="panel report-panel">
        <div className="panel-heading">
          <h2>
            <Database size={17} className="text-purple" />
            {title}
          </h2>
          <Status tone="green">
            {active === "document"
              ? "Local text reader"
              : "Saved workspace data"}
          </Status>
        </div>
        <p className="report-source">Source: {source}</p>
        {active === "business" && (
          <div className="report-period">
            <label>
              Reporting period{" "}
              <select
                value={range}
                onChange={(e) => setRange(e.target.value)}
                className="field-input filter-select"
              >
                <option value="month">This month to date</option>
                <option value="week">Last 7 days</option>
                <option value="30days">Last 30 days</option>
              </select>
            </label>
            <small>
              {start} — {today} · IST
            </small>
          </div>
        )}
        {active === "document" && (
          <div className="report-upload">
            <label>
              <Upload size={16} />
              Choose a text document
              <input
                type="file"
                accept=".txt,.md,.csv"
                aria-label="Choose a text document"
                onChange={async (e) => {
                  setErr("");
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    if (f.size > 60000 || !/\.(txt|md|csv)$/i.test(f.name))
                      throw new Error(
                        "Choose a .txt, .md, or .csv file no larger than 60 KB.",
                      );
                    const text = new TextDecoder("utf-8", {
                      fatal: true,
                    }).decode(await f.arrayBuffer());
                    if (!text.trim() || text.includes("\u0000"))
                      throw new Error(
                        "The document must contain readable UTF-8 text.",
                      );
                    setDoc({ name: f.name, text });
                    setQuery("");
                  } catch (error) {
                    setDoc(null);
                    setErr(
                      error instanceof Error
                        ? error.message
                        : "Could not read the document.",
                    );
                  }
                  e.target.value = "";
                }}
              />
            </label>
            <small>
              Up to 60 KB. Text stays in this browser unless you save a note.
            </small>
          </div>
        )}
        {active === "document" && doc && (
          <div className="search-field">
            <Search size={14} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find exact passages…"
              aria-label="Find passages"
            />
          </div>
        )}
        {err && <p className="form-error">{err}</p>}
        {hasRecords ? (
          <>
            <div className="report-results">
              {active === "business" ? (
                <div className="report-figures">
                  {[
                    [
                      "Net sales",
                      money(ledger.netSales),
                      `${ledger.saleCount} sales · ${ledger.creditCount} credits`,
                    ],
                    [
                      "Operating expenses",
                      money(ledger.expenses),
                      `${ledger.expenseCount} recorded expenses`,
                    ],
                    [
                      "Gross profit",
                      ledger.grossProfit === null
                        ? "Unavailable"
                        : money(ledger.grossProfit),
                      ledger.cogs === null
                        ? "Incomplete cost basis"
                        : "Net sales less " + money(ledger.cogs) + " COGS",
                    ],
                  ].map(([label, v, note]) => (
                    <div key={label}>
                      <small>{label}</small>
                      <strong>{v}</strong>
                      <span>{note}</span>
                    </div>
                  ))}
                </div>
              ) : active === "tasks" ? (
                todo.map((t) => (
                  <div className="report-line" key={t.id}>
                    <ListChecks size={15} />
                    <span>
                      <strong>{t.title}</strong>
                      <small>
                        {t.category} · Due {t.date}
                      </small>
                    </span>
                    <Link className="text-link" href="/tasks">
                      Open task list
                      <ArrowUpRight size={12} />
                    </Link>
                  </div>
                ))
              ) : active === "learning" ? (
                courses.map(
                  ({ c, e }) =>
                    c && (
                      <div className="report-line" key={c.id}>
                        <BookOpen size={15} />
                        <span>
                          <strong>{c.title}</strong>
                          <small>
                            {e.completed.length} of {c.lessons.length} lessons
                            completed
                          </small>
                        </span>
                        <Link className="text-link" href={"/learn/" + c.id}>
                          Open course
                          <ArrowUpRight size={12} />
                        </Link>
                      </div>
                    ),
                )
              ) : (
                <div className="document-lines">
                  {lines.slice(0, 200).map((l) => (
                    <p key={l.line}>
                      <b>{l.line}</b>
                      {l.text}
                    </p>
                  ))}
                  {lines.length > 200 && (
                    <small>
                      Showing the first 200 of {lines.length} matching lines.
                      Download to include all matches.
                    </small>
                  )}
                </div>
              )}
            </div>
            <div className="report-foot">
              <span>
                <ShieldCheck size={12} />{" "}
                {active === "document"
                  ? "Verbatim text, not an AI summary"
                  : "Calculated from your saved records"}
              </span>
              <div>
                <button className="button secondary small" onClick={download}>
                  <Download size={13} />
                  Download
                </button>
                <button className="button secondary small" onClick={save}>
                  <NotebookPen size={13} />
                  Save as note
                </button>
              </div>
            </div>
          </>
        ) : (
          <Empty
            title={
              active === "business"
                ? "No transactions in this period"
                : active === "tasks"
                  ? "No open tasks"
                  : active === "learning"
                    ? "No course enrollments"
                    : doc
                      ? "No matching passages"
                      : "Choose a document to read"
            }
            description={
              active === "business"
                ? "Add a sale or expense to calculate a ledger summary."
                : active === "tasks"
                  ? "Add a task with a due date to build your daily plan."
                  : active === "learning"
                    ? "Enroll in a published course to start your learning record."
                    : "The reader displays your document’s actual text and line numbers."
            }
          >
            {active === "tasks" ? (
              <button className="button secondary" onClick={() => edit("task")}>
                Add a task
              </button>
            ) : active === "business" ? (
              <Link className="button secondary" href="/business">
                Open Business OS
                <ArrowUpRight size={13} />
              </Link>
            ) : active === "learning" ? (
              <Link className="button secondary" href="/learn/library">
                Browse courses
                <ArrowUpRight size={13} />
              </Link>
            ) : null}
          </Empty>
        )}
      </section>
    </div>
  );
}
