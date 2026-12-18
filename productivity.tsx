"use client";
import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowUpRight,
  ArrowRight,
  FolderClosed,
  ListTodo,
  NotebookPen,
  CalendarDays,
  Sparkles,
  FileText,
  ListChecks,
  Send,
  Layers3,
  Workflow,
  Play,
  Calendar,
  Link2,
  ChevronLeft,
} from "lucide-react";
import { useWork } from "./provider";
import { ConfirmAction, useEditor, useRemove } from "./editor";
import { PageHeading, CheckBox, Empty, Status, ProgressBar, Busy } from "./ui";
import { dateLabel, day, type Entry } from "@/lib/types";
import { TaskPreview } from "./dashboard";
import { ResearchNotebook } from "./research";
export function TasksNotes({ tab = "tasks" }: { tab?: string }) {
  const { data, mutate, notify } = useWork();
  const edit = useEditor();
  const remove = useRemove();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("All");
  const kind = tab === "notes" ? "note" : "task";
  const all = data.entries.filter((e) => e.kind === kind);
  const filtered = all
    .filter(
      (e) =>
        (e.title + " " + e.body + " " + e.category)
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (filter === "All" ||
          kind === "note" ||
          (filter === "Completed" ? e.status === "Done" : e.status !== "Done")),
    )
    .sort((a, b) =>
      kind === "task"
        ? Number(a.status === "Done") - Number(b.status === "Done") ||
          a.date.localeCompare(b.date)
        : b.date.localeCompare(a.date),
    );
  return (
    <div className="inner-page">
      <PageHeading
        eyebrow="PERSONAL WORKSPACE"
        title="Tasks & Notes"
        description="A focused home for your next steps and your best ideas."
        action={
          <button className="button primary" onClick={() => edit(kind)}>
            <Plus size={15} />
            New {kind}
          </button>
        }
      />
      <div className="product-tabs">
        <Link href="/tasks" className={kind === "task" ? "active" : ""}>
          <ListTodo size={15} />
          My tasks
        </Link>
        <Link href="/notes" className={kind === "note" ? "active" : ""}>
          <NotebookPen size={15} />
          Notes
        </Link>
      </div>
      <section className="panel">
        <div className="table-tools">
          <div className="search-field">
            <Search size={15} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={"Search " + tab + "…"}
              aria-label={"Search " + tab}
            />
          </div>
          {kind === "task" && (
            <select
              className="field-input filter-select"
              aria-label="Task status filter"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option>All</option>
              <option>Open</option>
              <option>Completed</option>
            </select>
          )}
          <span className="record-count">
            {filtered.length} {tab}
          </span>
        </div>
        {filtered.length ? (
          kind === "task" ? (
            <div className="full-task-list">
              {filtered.map((t) => (
                <div
                  className={"full-task " + (t.status === "Done" ? "done" : "")}
                  key={t.id}
                >
                  <CheckBox
                    checked={t.status === "Done"}
                    label={"Complete " + t.title}
                    onClick={() =>
                      mutate({
                        action: "task-status",
                        id: t.id,
                        status: t.status === "Done" ? "Open" : "Done",
                      }).catch((e) => notify(e.message, true))
                    }
                  />
                  <button
                    className="task-detail"
                    onClick={() => edit("task", t)}
                  >
                    <strong>{t.title}</strong>
                    <small>
                      <CalendarDays size={11} />
                      {t.date === day() ? "Today" : dateLabel(t.date, true)}
                      <i /> {t.category}
                    </small>
                  </button>
                  <Status
                    tone={t.meta.priority === "High" ? "amber" : "purple"}
                  >
                    {String(t.meta.priority || "Medium")}
                  </Status>
                  <button
                    className="icon-button"
                    aria-label={"Delete " + t.title}
                    onClick={() => remove(t)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="notes-grid">
              {filtered.map((n) => (
                <article className="note-card" key={n.id}>
                  <div className="section-heading">
                    <NotebookPen size={17} className="text-purple" />
                    <Status>{n.category}</Status>
                  </div>
                  <button className="note-open" onClick={() => edit("note", n)}>
                    <h3>{n.title}</h3>
                    <p>{n.body}</p>
                  </button>
                  <div className="note-footer">
                    <span>{dateLabel(n.date, true)}</span>
                    <button
                      className="icon-button"
                      aria-label={"Delete " + n.title}
                      onClick={() => remove(n)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : (
          <Empty
            title={
              all.length
                ? "Nothing matches your search"
                : `Your ${tab} start here`
            }
            description={
              all.length
                ? "Try a different filter or search term."
                : `Create a ${kind} to keep your ideas and work together.`
            }
          >
            <button className="button secondary" onClick={() => edit(kind)}>
              <Plus size={14} />
              New {kind}
            </button>
          </Empty>
        )}
      </section>
    </div>
  );
}
function SubmitProject({ project }: { project: Entry }) {
  const { mutate, close } = useWork();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const url = String(f.get("url") || "").trim();
    if (url && !/^https?:\/\//i.test(url)) {
      setErr("Use an http or https project URL.");
      return;
    }
    setBusy(true);
    try {
      await mutate(
        {
          action: "save",
          entry: {
            ...project,
            status: "In review",
            meta: {
              ...project.meta,
              submission: String(f.get("reflection")),
              submissionUrl: url,
              submittedAt: new Date().toISOString(),
            },
          },
        },
        "Project submission saved.",
      );
      close();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="form-stack">
      <p className="dialog-copy">
        Save a project link and a reflection in your private portfolio. This
        submission is not a verified assessment.
      </p>
      <label>
        Project URL <small>Optional</small>
        <input
          name="url"
          type="url"
          maxLength={1000}
          placeholder="https://your-project.example"
          defaultValue={String(project.meta.submissionUrl || "")}
        />
      </label>
      <label>
        Your reflection
        <textarea
          name="reflection"
          required
          minLength={20}
          maxLength={1800}
          rows={5}
          placeholder="What did you build, and what would you improve?"
          defaultValue={String(project.meta.submission || "")}
        />
      </label>
      {err && <div className="form-error">{err}</div>}
      <button disabled={busy} className="button primary">
        {busy ? (
          <Busy />
        ) : (
          <>
            <Send size={14} />
            Save submission
          </>
        )}
      </button>
    </form>
  );
}
export function Projects({ id }: { id?: string }) {
  const { data, open, mutate, notify } = useWork();
  const edit = useEditor();
  const remove = useRemove();
  const [filter, setFilter] = useState("All");
  const all = data.entries.filter((e) => e.kind === "project");
  const p = all.find((p) => p.id === id);
  if (id && !p)
    return (
      <Empty
        title="Project not found"
        description="This project is not available in your workspace."
      >
        <Link className="button secondary" href="/projects">
          Back to projects
        </Link>
      </Empty>
    );
  if (p) {
    const milestones = String(
      p.meta.milestones ||
        "Define the scope\nBuild a first draft\nReview the result",
    )
      .split("\n")
      .filter(Boolean);
    const done = String(p.meta.doneMilestones || "")
      .split(",")
      .filter(Boolean)
      .map(Number);
    const toggle = async (i: number) => {
      const next = done.includes(i)
        ? done.filter((n) => n !== i)
        : [...done, i];
      await mutate({
        action: "save",
        entry: {
          ...p,
          meta: {
            ...p.meta,
            doneMilestones: next.join(","),
            progress: Math.round((next.length / milestones.length) * 100),
          },
        },
      });
    };
    return (
      <div className="inner-page">
        <Link href="/projects" className="back-link">
          <ChevronLeft size={14} />
          All projects
        </Link>
        <PageHeading
          eyebrow="PROJECT WORKSPACE"
          title={p.title}
          description={`${p.category} · Target ${dateLabel(p.date, true)}`}
          action={
            <button
              className="button secondary"
              onClick={() => edit("project", p)}
            >
              <Pencil size={14} />
              Edit project
            </button>
          }
        />
        <div className="two-column">
          <section className="panel project-brief">
            <div className="panel-heading">
              <h2>Project brief</h2>
              <Status>{p.status}</Status>
            </div>
            <p className="preserve">
              {p.body || "Add a brief to explain what you want to build."}
            </p>
            <div className="section-heading">
              <strong>Project progress</strong>
              <span>{String(p.meta.progress || 0)}%</span>
            </div>
            <ProgressBar value={Number(p.meta.progress || 0)} />
          </section>
          <section className="panel">
            <div className="panel-heading">
              <h2>
                <ListChecks size={17} className="text-purple" />
                Milestones
              </h2>
              <span className="muted">
                {done.length}/{milestones.length}
              </span>
            </div>
            {milestones.map((m, i) => (
              <div className="milestone-row" key={i}>
                <CheckBox
                  label={m}
                  checked={done.includes(i)}
                  onClick={() =>
                    toggle(i).catch((e) => notify(e.message, true))
                  }
                />
                <span>{m}</span>
              </div>
            ))}
          </section>
        </div>
        <section className="panel">
          <div className="panel-heading">
            <h2>
              <FolderClosed size={17} className="text-blue" />
              Project portfolio
            </h2>
            <button
              className="text-link"
              onClick={() =>
                open("Submit project", <SubmitProject project={p} />)
              }
            >
              {p.meta.submission ? "Update submission" : "Add submission"}
              <ArrowUpRight size={13} />
            </button>
          </div>
          {p.meta.submission ? (
            <div className="submission">
              <Status tone="green">Submission saved</Status>
              <p className="preserve">{String(p.meta.submission)}</p>
              {/^https?:\/\//i.test(String(p.meta.submissionUrl || "")) && (
                <a
                  className="text-link"
                  target="_blank"
                  rel="noreferrer"
                  href={String(p.meta.submissionUrl)}
                >
                  Open project
                  <ArrowUpRight size={13} />
                </a>
              )}
              <div className="soft-callout">
                <span>
                  Checklist feedback: {milestones.length - done.length}{" "}
                  milestones remain. This record is self-reported.
                </span>
              </div>
            </div>
          ) : (
            <Empty
              title="Document what you built"
              description="Save your work, reflect on the process, and keep a portfolio of practical projects."
            />
          )}
        </section>
        {data.liveAI ? (
          <Link
            className="button secondary"
            href={
              "/assistant?scope=personal&project=" + encodeURIComponent(p.id)
            }
          >
            <Sparkles size={14} />
            Document with Personal AI
          </Link>
        ) : (
          <button
            className="button secondary"
            onClick={() =>
              edit("note", undefined, {
                title: p.title + " — project brief",
                category: "Project documentation",
                body: [
                  p.title,
                  p.body,
                  "Status: " + p.status,
                  "Target date: " + p.date,
                  "Milestones:",
                  String(p.meta.milestones || "No milestones entered."),
                ].join("\n\n"),
              })
            }
          >
            <NotebookPen size={14} />
            Save project brief as a note
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="inner-page">
      <PageHeading
        eyebrow="PERSONAL WORKSPACE"
        title="My projects"
        description="Move from an idea to a finished piece of work."
        action={
          <button className="button primary" onClick={() => edit("project")}>
            <Plus size={15} />
            New project
          </button>
        }
      />
      <div className="toolbar-line">
        <div className="segmented">
          {["All", "Planning", "In progress", "In review", "Complete"].map(
            (s) => (
              <button
                key={s}
                className={filter === s ? "active" : ""}
                onClick={() => setFilter(s)}
              >
                {s}
              </button>
            ),
          )}
        </div>
      </div>
      <div className="project-grid">
        {all
          .filter((p) => filter === "All" || p.status === filter)
          .map((p, i) => (
            <article className="panel project-card" key={p.id}>
              <div className="section-heading">
                <span className={"icon-tile " + (i % 2 ? "green" : "purple")}>
                  <FolderClosed size={17} />
                </span>
                <Status>{p.status}</Status>
              </div>
              <Link href={"/projects/" + p.id}>
                <h3>{p.title}</h3>
                <p>
                  {p.body.split("\n")[0] ||
                    "An open project in your workspace."}
                </p>
              </Link>
              <div className="course-progress">
                <ProgressBar value={Number(p.meta.progress || 0)} />
                <b>{String(p.meta.progress || 0)}%</b>
              </div>
              <div className="project-card-footer">
                <span>{p.category}</span>
                <div>
                  <button
                    className="icon-button"
                    onClick={() => edit("project", p)}
                    aria-label={"Edit " + p.title}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    className="icon-button"
                    onClick={() => remove(p)}
                    aria-label={"Delete " + p.title}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </article>
          ))}
      </div>
      {!all.filter((p) => filter === "All" || p.status === filter).length && (
        <div className="panel">
          <Empty
            title="Room for your next idea"
            description="Create a project, define its milestones, and document what you build."
          >
            <button className="button primary" onClick={() => edit("project")}>
              Create project
            </button>
          </Empty>
        </div>
      )}
    </div>
  );
}
export function Personal() {
  const edit = useEditor();
  const { data } = useWork();
  return (
    <div className="inner-page">
      <div className="product-hero blue">
        <Image
          width={480}
          height={480}
          sizes="(max-width:760px) 150px, 300px"
          src="/images/personal.webp"
          alt="Blue orbital intelligence core"
        />
        <div className="eyebrow">NEXORA PERSONAL AI</div>
        <h1>Your personal workspace</h1>
        <p>Think clearly, plan your day, and turn ideas into action.</p>
        <Link className="button secondary" href="/assistant">
          <Sparkles size={15} />
          {data.liveAI ? "Open assistant" : "Open workspace tools"}
        </Link>
      </div>
      <div className="section-heading">
        <h2>Quick actions</h2>
      </div>
      <div className="action-grid">
        {[
          {
            name: "Capture a note",
            icon: NotebookPen,
            fn: () => edit("note"),
            desc: "Save an idea while it’s fresh.",
          },
          {
            name: "Plan a task",
            icon: ListTodo,
            fn: () => edit("task"),
            desc: "Give your next step a due date.",
          },
          {
            name: "Start a project",
            icon: FolderClosed,
            fn: () => edit("project"),
            desc: "Organize a practical goal.",
          },
        ].map((a) => (
          <button key={a.name} className="panel action-card" onClick={a.fn}>
            <a.icon size={21} className="text-purple" />
            <strong>{a.name}</strong>
            <p>{a.desc}</p>
            <ArrowUpRight size={13} />
          </button>
        ))}
      </div>
      <div className="two-column">
        <TaskPreview />
        <section className="panel">
          <div className="panel-heading">
            <h2>
              <NotebookPen size={17} className="text-purple" />
              Recent notes
            </h2>
            <Link href="/notes" className="text-link">
              View notes
              <ArrowUpRight size={12} />
            </Link>
          </div>
          {data.entries
            .filter((e) => e.kind === "note")
            .slice(0, 3)
            .map((n) => (
              <button
                className="simple-row"
                key={n.id}
                onClick={() => edit("note", n)}
              >
                <FileText size={16} />
                <span>
                  {n.title}
                  <small>{n.category}</small>
                </span>
                <ArrowUpRight size={13} />
              </button>
            ))}
          {!data.entries.some((e) => e.kind === "note") && (
            <Empty
              title="A space for your ideas"
              description="Add a note to start your personal knowledge collection."
            />
          )}
        </section>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>{data.liveAI ? "Assistant toolkit" : "Workspace tools"}</h2>
          <Status tone={data.liveAI ? "green" : "purple"}>
            {data.liveAI ? "AI provider configured" : "Workspace reports"}
          </Status>
        </div>
        <div className="toolkit-links">
          {(data.liveAI
            ? [
                [
                  "Writing assistant",
                  "/assistant?prompt=Draft%20a%20professional%20email",
                ],
                ["Daily planning", "/assistant?prompt=Plan%20my%20day"],
                ["Learning tutor", "/assistant?scope=learning"],
                ["Document intelligence", "/assistant?tool=document"],
              ]
            : [
                ["Daily planner", "/reports?view=tasks"],
                ["Business ledger", "/reports?view=business"],
                ["Learning progress", "/reports?view=learning"],
                ["Document reader", "/reports?view=document"],
              ]
          ).map(([name, href]) => (
            <Link href={href} key={name}>
              {name}
              <ArrowUpRight size={13} />
            </Link>
          ))}
        </div>
      </section>
      <ResearchNotebook />
    </div>
  );
}
export function Automations() {
  const { data, open, mutate } = useWork();
  const edit = useEditor();
  const remove = useRemove();
  const all = data.entries.filter((e) => e.kind === "workflow");
  return (
    <div className="inner-page">
      <PageHeading
        eyebrow="WORKSPACE TOOLS"
        title="Automations"
        description="Turn repeated work into simple, approved workflows."
        action={
          <button className="button primary" onClick={() => edit("workflow")}>
            <Plus size={14} />
            New workflow
          </button>
        }
      />
      <div className="section-heading">
        <h2>Workflow templates</h2>
        <Status tone="green">Local actions available</Status>
      </div>
      <div className="action-grid">
        {[
          {
            t: "Daily plan",
            icon: Calendar,
            desc: "Turn open tasks into a daily planning note.",
          },
          {
            t: "Stock review",
            icon: Layers3,
            desc: "Collect low-stock products in a review note.",
          },
          {
            t: "Weekly business report",
            icon: FileText,
            desc: "Summarize seven days of revenue and expenses.",
          },
        ].map((w) => (
          <button
            className="panel action-card"
            key={w.t}
            onClick={() =>
              edit("workflow", undefined, {
                title: w.t,
                category: w.t,
                body: w.desc,
              })
            }
          >
            <w.icon size={21} className="text-purple" />
            <strong>{w.t}</strong>
            <p>{w.desc}</p>
            <span className="text-link">
              Use template
              <ArrowRight size={12} />
            </span>
          </button>
        ))}
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>
            <Workflow size={17} className="text-purple" />
            My workflows
          </h2>
          <span className="muted">{all.length} saved</span>
        </div>
        {all.length ? (
          all.map((w) => (
            <div className="workflow-row" key={w.id}>
              <span className="icon-tile purple">
                <Workflow size={17} />
              </span>
              <div>
                <strong>{w.title}</strong>
                <small>Manual trigger → {w.category} → Save note</small>
              </div>
              <button
                className="button secondary small"
                onClick={() =>
                  open(
                    "Approve workflow run",
                    <ConfirmAction
                      label="Approve & run"
                      description={`“${w.title}” will read your ${w.category === "Stock review" ? "inventory" : w.category === "Daily plan" ? "open tasks" : "last seven days of sales and expenses"} and save one new note. Nothing will be sent outside your workspace.`}
                      run={() =>
                        mutate(
                          { action: "run-workflow", id: w.id, approved: true },
                          "Workflow complete. Your new note is in Tasks & Notes.",
                        )
                      }
                    />,
                  )
                }
              >
                <Play size={12} />
                Run
              </button>
              <button
                className="icon-button"
                aria-label={"Delete " + w.title}
                onClick={() => remove(w)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        ) : (
          <Empty
            title="Build your first workflow"
            description="Choose a template above. You review and approve every run."
          />
        )}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <h2>
            <Link2 size={17} />
            External integrations
          </h2>
          <Status tone="amber">Not connected</Status>
        </div>
        <p className="section-description">
          Email delivery, calendar sync, and customer messaging require
          configured external providers. No external actions are enabled.
        </p>
      </section>
    </div>
  );
}
