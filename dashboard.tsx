"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { prepareAssistantDraft } from "@/lib/assistant-handoff";
import { useRef, useEffect, useState } from "react";
import {
  Sparkles,
  CalendarDays,
  SlidersHorizontal,
  ArrowRight,
  ArrowUpRight,
  GraduationCap,
  ChartNoAxesCombined,
  ListChecks,
  BookOpen,
  Flame,
  Target,
  Plus,
  FolderClosed,
  ChevronRight,
  ListTodo,
  Layers3,
  WandSparkles,
} from "lucide-react";
import { useWork } from "./provider";
import { Customize, useEditor } from "./editor";
import { BusinessChart } from "./chart";
import { CommandPalette } from "./shell";
import { ProductDirectory, directory } from "./product-directory";
import { CheckBox, CourseArt, Empty, ProgressBar } from "./ui";
import { day, dateLabel, getStreak, progress } from "@/lib/types";
export function LearningSummary() {
  const { data } = useWork();
  const enrolled = data.enrollments
    .map((e) => ({ e, c: data.courses.find((c) => c.id === e.courseId) }))
    .filter((a) => a.c);
  const today = data.enrollments
    .flatMap((e) => e.activity)
    .filter((d) => d.slice(0, 10) === day()).length;
  const goal = data.profile.prefs.goal;
  return (
    <section className="panel learning-summary">
      <div className="panel-heading">
        <h2>
          <span className="panel-icon purple">
            <BookOpen size={17} />
          </span>
          Learning progress
        </h2>
        <Link href="/learn" className="text-link">
          View all
          <ArrowUpRight size={12} />
        </Link>
      </div>
      {enrolled.length ? (
        <>
          <div className="learning-list">
            {enrolled.slice(0, 2).map(
              ({ e, c }) =>
                c && (
                  <Link
                    href={"/learn/" + c.id}
                    key={c.id}
                    className="learning-item"
                  >
                    <CourseArt course={c} />
                    <div className="learning-item-copy">
                      <strong>{c.title}</strong>
                      <span>
                        {e.completed.length} of {c.lessons.length} lessons
                        completed
                      </span>
                      <div className="course-progress">
                        <ProgressBar value={progress(e, c)} color={c.color} />
                        <b>{progress(e, c)}%</b>
                      </div>
                    </div>
                  </Link>
                ),
            )}
          </div>
          <div className="learning-bottom">
            <div>
              <Flame size={16} className="text-amber" />
              <span>
                <strong>{getStreak(data.enrollments)} day</strong> streak
              </span>
            </div>
            <i />
            <div>
              <Target size={15} className="text-purple" />
              <span>
                Daily goal{" "}
                <strong>
                  {today}/{goal}
                </strong>
              </span>
            </div>
          </div>
        </>
      ) : (
        <Empty
          icon={GraduationCap}
          title="Your learning starts here"
          description="Enroll in a practical course to track your progress."
        >
          <Link className="button secondary" href="/learn">
            Browse courses
            <ArrowRight size={13} />
          </Link>
        </Empty>
      )}
    </section>
  );
}
export function TaskPreview() {
  const { data, mutate, notify } = useWork();
  const edit = useEditor();
  const tasks = data.entries
    .filter((e) => e.kind === "task")
    .sort(
      (a, b) =>
        Number(a.status === "Done") - Number(b.status === "Done") ||
        a.date.localeCompare(b.date),
    )
    .slice(0, 3);
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>
          <span className="panel-icon amber">
            <ListChecks size={17} />
          </span>
          Upcoming tasks
        </h2>
        <button className="text-link" onClick={() => edit("task")}>
          <Plus size={13} />
          Add task
        </button>
      </div>
      <div className="task-preview">
        {tasks.map((t) => (
          <div
            className={"mini-task " + (t.status === "Done" ? "done" : "")}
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
            <button className="task-name" onClick={() => edit("task", t)}>
              {t.title}
            </button>
            <span
              className={
                "tag " +
                (t.category === "Business"
                  ? "green"
                  : t.category === "Learning"
                    ? "purple"
                    : "blue")
              }
            >
              {t.category}
            </span>
          </div>
        ))}
        {!tasks.length && (
          <Empty
            icon={ListTodo}
            title="No upcoming tasks"
            description="Give your next action a name and a due date."
          />
        )}
      </div>
      <Link className="panel-footer-link" href="/tasks">
        All tasks
        <ArrowRight size={13} />
      </Link>
    </section>
  );
}
export default function Dashboard() {
  const { data, open, ready } = useWork();
  const router = useRouter();
  const [command, setCommand] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const edit = useEditor();
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, []);
  const ask = (p: string) => {
    if (p.trim()) {
      const scope =
        p === "Analyze my business"
          ? "business"
          : p === "Suggest a lesson"
            ? "learning"
            : "personal";
      prepareAssistantDraft(data.profile.id, p.trim(), scope);
      router.push("/assistant?scope=" + scope);
    } else ref.current?.focus();
  };
  const products = directory.filter((w) => data.profile.prefs[w.id]);
  return (
    <div className="dashboard">
      <header className="member-welcome">
        <div className="member-welcome-art" aria-hidden="true" />
        <div>
          <div className="overview-brow">
            <span />
            WORKSPACE OVERVIEW
          </div>
          <h1>Welcome, {data.profile.name.split(" ")[0]}</h1>
          <p>Your work, learning, and next steps at a glance.</p>
          <div className="member-date">
            <CalendarDays size={13} />
            {dateLabel(day())}
            <i />
            <span className="scope-dot" />
            Private workspace
          </div>
        </div>
      </header>
      {!data.liveAI ? (
        <section className="ask-section" aria-label="Workspace quick actions">
          <div className="workspace-quickbar">
            <button
              onClick={() => open("Search workspace", <CommandPalette />)}
            >
              <Layers3 size={17} className="text-purple" />
              Find a page, project, task, or course…
            </button>
            <kbd>⌘ K</kbd>
          </div>
          <div className="prompt-suggestions">
            <span>Quick actions</span>
            {[
              ["Daily planner", "tasks"],
              ["Ledger report", "business"],
              ["Learning progress", "learning"],
            ].map(([name, view]) => (
              <button
                key={view}
                onClick={() => router.push("/reports?view=" + view)}
              >
                {name}
                <ArrowUpRight size={11} />
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="ask-section" aria-label="AI command bar">
          <form
            className="ai-command"
            onSubmit={(e) => {
              e.preventDefault();
              ask(command);
            }}
          >
            <span className="command-glyph">
              <Sparkles size={21} />
            </span>
            <input
              ref={ref}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="Ask Nexora anything, or give it a task…"
              aria-label="Ask Nexora a question"
              maxLength={10000}
            />
            <kbd>⌘ J</kbd>
            <button type="submit" aria-label="Send to Nexora">
              <ArrowRight size={18} />
            </button>
          </form>
          <div className="prompt-suggestions">
            <span>Try asking</span>
            {[
              { label: "Plan my day", icon: ListChecks },
              { label: "Analyze my business", icon: ChartNoAxesCombined },
              { label: "Suggest a lesson", icon: BookOpen },
            ].map((p) => (
              <button key={p.label} onClick={() => ask(p.label)}>
                <p.icon size={12} />
                {p.label}
                <ArrowUpRight className="suggest-arrow" size={10} />
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="workspaces-section">
        <div className="section-heading">
          <h2>Your workspaces</h2>
          <button
            className="subtle-button"
            onClick={() => open("Customize dashboard", <Customize />)}
          >
            <SlidersHorizontal size={13} />
            Customize
          </button>
        </div>
        <ProductDirectory member prefs={data.profile.prefs} />
        {!products.length && (
          <div className="panel">
            <Empty
              title="Choose your workspaces"
              description="Use Customize to put the products you use on your dashboard."
            />
          </div>
        )}
      </section>
      <div className="snapshot-heading">
        <div>
          <span className="snapshot-rule" />
          <span>WORKSPACE SNAPSHOT</span>
        </div>
        <span>
          <i className="tiny-dot green" />
          Your saved records
        </span>
      </div>
      <div className="dashboard-grid">
        {data.profile.prefs.business && <BusinessChart />}
        {data.profile.prefs.learning && <LearningSummary />}
        {data.profile.prefs.showTasks && <TaskPreview />}
        <section className="panel recent-projects">
          <div className="panel-heading">
            <h2>
              <span className="panel-icon blue">
                <FolderClosed size={17} />
              </span>
              Recent projects
            </h2>
            <Link href="/projects" className="text-link">
              View all
              <ArrowUpRight size={12} />
            </Link>
          </div>
          {data.entries
            .filter((e) => e.kind === "project")
            .slice(0, 2)
            .map((p, i) => (
              <Link
                className="mini-project"
                key={p.id}
                href={"/projects/" + p.id}
              >
                <span
                  className={"project-mini-art " + (i ? "green" : "purple")}
                >
                  {i ? <Layers3 size={20} /> : <WandSparkles size={20} />}
                </span>
                <div>
                  <strong>{p.title}</strong>
                  <span>
                    {p.category} <i /> {p.status}
                  </span>
                </div>
                <ChevronRight size={14} />
              </Link>
            ))}
          {!data.entries.some((e) => e.kind === "project") && (
            <Empty
              icon={FolderClosed}
              title="Build something new"
              description="Turn a course or idea into a real project."
            >
              <button
                className="button secondary"
                onClick={() => edit("project")}
              >
                Create a project
              </button>
            </Empty>
          )}
        </section>
      </div>
    </div>
  );
}
