"use client";
import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Plus,
  History,
  Sparkles,
  Paperclip,
  ArrowUp,
  ArrowUpRight,
  Search,
  Pencil,
  Trash2,
  MessageSquare,
  X,
  FileText,
  ListChecks,
  ChartNoAxesCombined,
  Copy,
  NotebookPen,
} from "lucide-react";
import { api, useWork } from "./provider";
import { WorkspaceReports } from "./reports";
import { Brand, Busy, Empty, Status } from "./ui";
import { ConfirmAction, useEditor } from "./editor";
import { type ChatMessage, type Conversation } from "@/lib/types";
import { AnswerReceipt, EvidenceInspector } from "./intelligence-evidence";
import {
  type ActionIntent,
  type TurnDetails,
  type IntelligenceScope,
  type PeriodPreset,
  scopeNames,
  periodNames,
  periodPresets,
} from "@/lib/intelligence";
import {
  peekAssistantDraft,
  clearAssistantDraft,
} from "@/lib/assistant-handoff";
import {
  ShieldCheck,
  Database,
  ScanLine,
  Layers3,
  Plug,
  LockKeyhole,
  ListPlus,
} from "lucide-react";
function Rename({ thread }: { thread: Conversation }) {
  const { mutate, close } = useWork();
  const [title, setTitle] = useState(thread.title);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await mutate(
            {
              action: "conversation",
              id: thread.id,
              operation: "rename",
              title,
            },
            "Conversation renamed.",
          );
          close();
        } catch (e) {
          setErr((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Conversation title
        <input
          autoFocus
          required
          maxLength={180}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      {err && <div className="form-error">{err}</div>}
      <button className="button primary" disabled={busy}>
        {busy ? <Busy /> : "Save title"}
      </button>
    </form>
  );
}
function ChatHistory({
  choose,
  removed,
}: {
  choose: (c: Conversation) => void;
  removed: (id: string) => void;
}) {
  const { data, close, open, mutate } = useWork();
  const [q, setQ] = useState("");
  const items = data.conversations.filter((c) =>
    c.title.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="search-field">
        <Search size={15} />
        <input
          placeholder="Search conversations…"
          aria-label="Search conversations"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="history-list">
        {items.map((c) => (
          <div className="history-row" key={c.id}>
            <MessageSquare size={16} />
            <button
              onClick={() => {
                close();
                choose(c);
              }}
            >
              <strong>{c.title}</strong>
              <small>
                {c.scope} · {new Date(c.createdAt).toLocaleDateString()}
              </small>
            </button>
            <button
              className="icon-button"
              aria-label={"Rename " + c.title}
              onClick={() => open("Rename conversation", <Rename thread={c} />)}
            >
              <Pencil size={13} />
            </button>
            <button
              className="icon-button"
              aria-label={"Delete " + c.title}
              onClick={() =>
                open(
                  "Delete conversation?",
                  <ConfirmAction
                    danger
                    label="Delete chat"
                    description="All messages in this conversation will be permanently removed."
                    run={async () => {
                      await mutate(
                        {
                          action: "conversation",
                          id: c.id,
                          operation: "delete",
                        },
                        "Conversation deleted.",
                      );
                      removed(c.id);
                    }}
                  />,
                )
              }
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        {!items.length && (
          <Empty
            title={q ? "No matching conversations" : "Start a conversation"}
            description={
              q
                ? "Try a different search term."
                : "Your saved conversations will appear here after your first message."
            }
          />
        )}
      </div>
    </>
  );
}
export function Assistant() {
  const { data, refresh, notify, open } = useWork();
  const params = useSearchParams();
  const router = useRouter();
  const [handoff] = useState(() => peekAssistantDraft(data.profile.id));
  const initialScope: IntelligenceScope =
    handoff?.scope ||
    (params.get("scope") === "business"
      ? "business"
      : params.get("scope") === "learning"
        ? "learning"
        : "personal");
  const [scope, setScope] = useState<IntelligenceScope>(initialScope);
  const [period, setPeriod] = useState<PeriodPreset>("month");
  const [intent, setIntent] = useState<ActionIntent>("answer");
  const [view, setView] = useState<"chat" | "reports">(
    data.liveAI ? "chat" : "reports",
  );
  const [items, setItems] = useState<ChatMessage[]>([]);
  const [cid, setCid] = useState("");
  const [input, setInput] = useState(
    () =>
      handoff?.prompt ||
      params.get("prompt")?.slice(0, 10000) ||
      (params.get("project")
        ? "Help me document the selected project using its saved brief."
        : params.get("lesson")
          ? "Explain the selected lesson and give me a hint for its exercise."
          : ""),
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [stage, setStage] = useState("");
  const [earlier, setEarlier] = useState(false);
  const [doc, setDoc] = useState<{ name: string; content: string } | null>(
    null,
  );
  const [showUpload, setShowUpload] = useState(
    params.get("tool") === "document",
  );
  const [projectId, setProject] = useState(params.get("project") || undefined);
  const [lessonId, setLesson] = useState(params.get("lesson") || undefined);
  const lock = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const edit = useEditor();
  useEffect(() => {
    clearAssistantDraft(handoff);
    if (params.has("prompt")) {
      const q = new URLSearchParams(params.toString());
      q.delete("prompt");
      router.replace("/assistant" + (q.size ? "?" + q.toString() : ""), {
        scroll: false,
      });
    }
  }, [handoff, params, router]);
  useEffect(
    () => () => {
      abort.current?.abort();
    },
    [],
  );
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [items.length]);
  const inspect = () =>
    open(
      "Workspace evidence",
      <EvidenceInspector
        scope={view === "reports" && scope === "personal" ? "business" : scope}
        period={period}
        projectId={projectId}
        lessonId={lessonId}
        lockSelection={view === "chat"}
      />,
      true,
    );
  const newChat = () => {
    if (lock.current) return;
    setCid("");
    setItems([]);
    setInput("");
    setErr("");
    setDoc(null);
    setEarlier(false);
    setProject(undefined);
    setLesson(undefined);
    setIntent("answer");
    setView(data.liveAI ? "chat" : "reports");
    router.replace("/assistant?scope=" + scope, { scroll: false });
    area.current?.focus();
  };
  const changeScope = (v: IntelligenceScope) => {
    if (cid || busy) return;
    setScope(v);
    setProject(undefined);
    setLesson(undefined);
  };
  const updateDetail = (detail: TurnDetails) =>
    setItems((list) =>
      list.map((m) =>
        m.id === detail.messageId ? { ...m, details: detail } : m,
      ),
    );
  async function choose(t: Conversation) {
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ messages: ChatMessage[]; hasEarlier: boolean }>(
        "/api/chat?id=" + encodeURIComponent(t.id),
      );
      setItems(r.messages);
      setEarlier(r.hasEarlier);
      setCid(t.id);
      setScope(t.scope as IntelligenceScope);
      setProject(undefined);
      setLesson(undefined);
      setInput("");
      setDoc(null);
      setIntent("answer");
      setView("chat");
      const recent = r.messages.filter((m) => m.details).at(-1)?.details;
      if (recent) {
        setProject(recent.snapshot.selection?.projectId);
        setLesson(recent.snapshot.selection?.lessonId);
        const p = periodPresets.find(
          (p) => periodNames[p] === recent.snapshot.period.label,
        );
        if (p) setPeriod(p);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    const prompt = input.trim();
    if (!data.liveAI || !prompt || lock.current) return;
    lock.current = true;
    setBusy(true);
    setStage("Reading authorized context");
    setErr("");
    const selectedDoc = doc;
    const id = crypto.randomUUID();
    const controller = new AbortController();
    abort.current = controller;
    setInput("");
    setDoc(null);
    setItems((last) => [
      ...last,
      {
        id,
        role: "user",
        content:
          prompt + (selectedDoc ? "\n\nAttached: " + selectedDoc.name : ""),
        createdAt: new Date().toISOString(),
        mode: "live",
      },
    ]);
    let finished = false;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          prompt,
          scope,
          period,
          intent,
          conversationId: cid || undefined,
          document: selectedDoc || undefined,
          projectId: scope === "personal" ? projectId : undefined,
          lessonId: scope === "learning" ? lessonId : undefined,
        }),
      });
      if (!res.ok)
        throw new Error((await res.json()).error || "Request failed.");
      const thread = res.headers.get("X-Conversation-Id");
      if (res.headers.get("X-Nexora-Mode") !== "live" || !res.body || !thread)
        throw new Error("No verified provider response was received.");
      const reader = res.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        buffer += decoder.decode(part.value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const d = JSON.parse(line);
          if (d.error) throw new Error(d.error);
          if (d.stage) setStage(d.stage);
          if (d.done && d.details && typeof d.text === "string") {
            finished = true;
            setCid(thread);
            setItems((last) => [
              ...last,
              {
                id: d.id,
                role: "assistant",
                content: d.text,
                createdAt: new Date().toISOString(),
                mode: "live",
                details: d.details,
              },
            ]);
          }
        }
      }
      if (!finished)
        throw new Error(
          "The connection ended before a verified answer arrived. Check history before trying again.",
        );
      await refresh().catch(() =>
        notify("Answer saved. Refresh to update your usage counter."),
      );
    } catch (e) {
      if (!finished) {
        setItems((last) => last.filter((m) => m.id !== id));
        setInput(prompt);
        setDoc(selectedDoc);
      }
      setErr(
        controller.signal.aborted
          ? "Request stopped. Check your history before retrying."
          : (e as Error).message,
      );
    } finally {
      lock.current = false;
      setBusy(false);
      setStage("");
      abort.current = null;
    }
  }
  const history = () =>
    open(
      "Conversation history",
      <ChatHistory
        choose={choose}
        removed={(id) => {
          if (id === cid) newChat();
        }}
      />,
    );
  const limit = data.plans.find((p) => p.id === data.profile.plan)?.limit;
  const prompts =
    scope === "business"
      ? [
          [
            "Summarize my ledger",
            "Summarize my sales, expenses, and cash surplus with sources.",
          ],
          [
            "Compare performance",
            "Compare this reporting period with the previous equal-length period.",
          ],
          [
            "Review inventory",
            "Which items are at or below their reorder point?",
          ],
          [
            "Prepare a report",
            "Create a report explaining my business results for the selected period.",
          ],
        ]
      : scope === "learning"
        ? [
            [
              "Explain a lesson",
              "Explain my selected lesson or tell me what context you need.",
            ],
            ["Review my progress", "Summarize my saved learning progress."],
            [
              "Plan my next step",
              "Suggest a practical next step using my enrollments.",
            ],
            [
              "Draft a study task",
              "Create a task to continue my current learning project.",
            ],
          ]
        : [
            [
              "Plan my day",
              "Help me prioritize my open tasks using their due dates.",
            ],
            [
              "Review my projects",
              "Summarize my current projects and their saved statuses.",
            ],
            [
              "Draft a task",
              "Create a task based on my most urgent open project.",
            ],
            [
              "Write a brief",
              "Create a report summarizing my open tasks and projects.",
            ],
          ];
  return (
    <div className="intelligence-desk">
      <header className="intelligence-hero">
        <div className="eyebrow">
          <span className="signal-dot" />
          WORKSPACE INTELLIGENCE
        </div>
        <h1>Nexora Intelligence</h1>
        <p>
          Understand your workspace. Trace the numbers. Decide what happens
          next.
        </p>
        <div className="intel-tags">
          <span>
            <ShieldCheck size={12} />
            Owner-scoped records
          </span>
          <i />
          <span>
            <Database size={12} />
            Source-linked answers
          </span>
          <i />
          <span>
            <LockKeyhole size={12} />
            Reviewed actions
          </span>
        </div>
      </header>
      <div className="intel-toolbar">
        <div className="intel-channels" aria-label="Intelligence views">
          {data.liveAI || items.length > 0 ? (
            <button
              disabled={busy}
              className={view === "chat" ? "selected" : ""}
              onClick={() => setView("chat")}
            >
              <Sparkles size={13} />
              {data.liveAI ? "Assistant" : "Saved conversation"}
            </button>
          ) : null}
          <button
            disabled={busy}
            className={view === "reports" ? "selected" : ""}
            onClick={() => setView("reports")}
          >
            <ChartNoAxesCombined size={13} />
            Workspace reports
          </button>
        </div>
        <div>
          <button
            className="button secondary small"
            disabled={busy}
            onClick={history}
          >
            <History size={13} />
            History
          </button>
          {data.liveAI && (
            <button
              className="button primary small"
              disabled={busy}
              onClick={newChat}
            >
              <Plus size={14} />
              New chat
            </button>
          )}
        </div>
      </div>
      <div className="intel-scope-strip">
        <div>
          <Layers3 size={15} />
          <strong>{data.profile.organization}</strong>
        </div>
        <div className="intel-scope-controls">
          {view === "chat" && (
            <>
              <select
                className="field-input filter-select"
                aria-label="Assistant workspace scope"
                value={scope}
                disabled={!!cid || busy}
                onChange={(e) =>
                  changeScope(e.target.value as IntelligenceScope)
                }
              >
                {Object.entries(scopeNames).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              {scope === "business" && (
                <select
                  className="field-input filter-select"
                  aria-label="AI reporting period"
                  value={period}
                  disabled={busy}
                  onChange={(e) => setPeriod(e.target.value as PeriodPreset)}
                >
                  {periodPresets.map((k) => (
                    <option key={k} value={k}>
                      {periodNames[k]}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
          <button className="text-link" onClick={inspect}>
            <ScanLine size={13} />
            Inspect sources
          </button>
        </div>
      </div>
      {!data.liveAI && (
        <div className="provider-note">
          <span className="icon-tile purple">
            <Plug size={16} />
          </span>
          <div>
            <strong>AI chat is not configured</strong>
            <p>
              Local reports and saved conversations remain available. No prompt
              is sent, no response is simulated, and no AI allowance is
              consumed.
            </p>
          </div>
        </div>
      )}
      {err && (
        <div className="form-error" role="alert">
          {err}
        </div>
      )}
      {view === "reports" ? (
        <WorkspaceReports />
      ) : (
        <div className={"chat-stage " + (items.length ? "has-messages" : "")}>
          {!items.length ? (
            <div className="chat-welcome">
              <div className="chat-orb">
                <Image
                  width={140}
                  height={140}
                  sizes="96px"
                  src="/images/personal.webp"
                  alt="Nexora intelligence core"
                />
              </div>
              <div className="eyebrow">{scopeNames[scope]}</div>
              <h2>What would you like to understand?</h2>
              <p>
                {data.profile.prefs.aiContext
                  ? "Ask about the selected scope. Workspace figures come with sources and calculation receipts."
                  : "Workspace sharing is off. Inspect sources to choose whether your records may be included."}
              </p>
              <div className="chat-starters">
                {prompts.map(([label, question], i) => (
                  <button
                    key={label}
                    disabled={busy}
                    onClick={() => {
                      setInput(question);
                      setIntent(
                        i === 3 && question.startsWith("Create a report")
                          ? "report"
                          : question.startsWith("Create a task")
                            ? "task"
                            : "answer",
                      );
                      area.current?.focus();
                    }}
                  >
                    <span
                      className={
                        "icon-tile " + ["green", "blue", "purple", "amber"][i]
                      }
                    >
                      {i === 0 ? (
                        <ChartNoAxesCombined size={16} />
                      ) : i === 1 ? (
                        <Layers3 size={16} />
                      ) : i === 2 ? (
                        <ListChecks size={16} />
                      ) : (
                        <FileText size={16} />
                      )}
                    </span>
                    <strong>{label}</strong>
                    <ArrowUpRight size={12} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="messages">
              {earlier && (
                <p className="history-limit">
                  Showing the most recent 100 messages. Your full history is
                  included in Data export.
                </p>
              )}
              {items.map((m) => (
                <article className={"message " + m.role} key={m.id}>
                  <div className="message-label">
                    {m.role === "assistant" ? (
                      <>
                        <Brand small />
                        <strong>Nexora</strong>
                        <Status>
                          {m.details
                            ? m.details.snapshot.facts.length
                              ? "Sourced response"
                              : "AI response"
                            : m.mode === "live"
                              ? "Previous AI response"
                              : "Archived local response"}
                        </Status>
                      </>
                    ) : (
                      <>
                        <span className="user-dot" />
                        <strong>You</strong>
                      </>
                    )}
                  </div>
                  {m.details ? (
                    <AnswerReceipt detail={m.details} onChange={updateDetail} />
                  ) : (
                    <div className="message-text">{m.content}</div>
                  )}
                  {m.role === "assistant" && (
                    <div className="message-actions">
                      <button
                        className="text-link"
                        onClick={() =>
                          navigator.clipboard
                            .writeText(m.content)
                            .then(() => notify("Response copied."))
                            .catch(() =>
                              notify(
                                "Clipboard permission is unavailable.",
                                true,
                              ),
                            )
                        }
                      >
                        <Copy size={12} />
                        Copy
                      </button>
                      <button
                        className="text-link"
                        onClick={() =>
                          edit("note", undefined, {
                            title: m.content.split("\n")[0].slice(0, 100),
                            body: m.content,
                            category: "Assistant notes",
                          })
                        }
                      >
                        <NotebookPen size={12} />
                        Save as note
                      </button>
                    </div>
                  )}
                </article>
              ))}
              {busy && (
                <div className="thinking" role="status">
                  <Busy label={stage || "Loading conversation…"} />
                </div>
              )}
              <div ref={bottom} />
            </div>
          )}
          {data.liveAI && (
            <div className="composer-zone">
              <div className="intel-mode-controls">
                <span>Request</span>
                {(["answer", "task", "report"] as const).map((v) => (
                  <button
                    className={intent === v ? "selected" : ""}
                    aria-pressed={intent === v}
                    disabled={busy}
                    key={v}
                    onClick={() => setIntent(v)}
                  >
                    {v === "answer" ? (
                      <MessageSquare size={11} />
                    ) : v === "task" ? (
                      <ListPlus size={11} />
                    ) : (
                      <FileText size={11} />
                    )}{" "}
                    {v === "answer"
                      ? "Ask a question"
                      : v === "task"
                        ? "Draft task"
                        : "Draft report"}
                  </button>
                ))}
              </div>
              {showUpload && (
                <div className="document-hint">
                  <FileText size={14} />
                  <p>
                    Attach a UTF-8 .txt, .md, or .csv file up to 60 KB. Sending
                    a message shares the selected file with the configured
                    provider.
                  </p>
                  <button
                    className="icon-button"
                    aria-label="Dismiss document help"
                    onClick={() => setShowUpload(false)}
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
              <form
                className="composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                {doc && (
                  <div className="attachment">
                    <FileText size={12} />
                    {doc.name}
                    <button
                      type="button"
                      aria-label="Remove document"
                      onClick={() => setDoc(null)}
                    >
                      <X size={11} />
                    </button>
                  </div>
                )}
                <textarea
                  ref={area}
                  aria-label="Message Nexora"
                  rows={2}
                  maxLength={10000}
                  disabled={busy}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    intent === "answer"
                      ? "Ask a question about your workspace…"
                      : intent === "task"
                        ? "Describe the task you want to draft…"
                        : "What should your report cover?"
                  }
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                />
                <div className="composer-tools">
                  <div>
                    <button
                      type="button"
                      className="attach-button"
                      disabled={busy}
                      onClick={() => {
                        setShowUpload(true);
                        files.current?.click();
                      }}
                    >
                      <Paperclip size={13} />
                      Attach file
                    </button>
                    <input
                      type="file"
                      ref={files}
                      className="sr-only"
                      aria-label="Attach text document"
                      accept=".txt,.md,.csv"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          if (
                            f.size > 60000 ||
                            !/\.(txt|md|csv)$/i.test(f.name)
                          )
                            throw new Error(
                              "Choose a text document no larger than 60 KB.",
                            );
                          const content = new TextDecoder("utf-8", {
                            fatal: true,
                          }).decode(await f.arrayBuffer());
                          if (!content.trim() || content.includes("\u0000"))
                            throw new Error(
                              "The document must contain readable text.",
                            );
                          setDoc({ name: f.name, content });
                          setErr("");
                        } catch (err) {
                          setErr((err as Error).message);
                        } finally {
                          e.target.value = "";
                        }
                      }}
                    />
                    <button
                      className="text-link"
                      type="button"
                      onClick={inspect}
                    >
                      <ShieldCheck size={12} />
                      Context {data.profile.prefs.aiContext ? "on" : "off"}
                    </button>
                  </div>
                  {busy ? (
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => abort.current?.abort()}
                    >
                      Stop
                    </button>
                  ) : (
                    <button
                      className="send-button"
                      type="submit"
                      aria-label="Send message"
                      disabled={!input.trim()}
                    >
                      <ArrowUp size={16} />
                    </button>
                  )}
                </div>
              </form>
              <div className="chat-disclosure">
                <span>
                  <i className="tiny-dot green" />
                  Provider configured ·{" "}
                  {intent === "answer"
                    ? "Read-only answer"
                    : "Draft requires your confirmation"}
                </span>
                <span>
                  {data.usage}
                  {limit !== undefined ? "/" + limit : ""} requests
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
