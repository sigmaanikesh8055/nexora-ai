"use client";
import Image from "next/image";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  GraduationCap,
  CheckCheck,
  Flame,
  Target,
  Search,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  Clock3,
  Lightbulb,
  FolderClosed,
  Sparkles,
  Trash2,
  Download,
  Send,
} from "lucide-react";
import { api, useWork } from "./provider";
import { useEditor, ConfirmAction } from "./editor";
import {
  CourseArt,
  CourseCover,
  Busy,
  Empty,
  PageHeading,
  ProgressBar,
  Status,
} from "./ui";
import { Metric } from "./business";
import { progress, getStreak, type Course, type Lesson } from "@/lib/types";
function CourseCard({ course }: { course: Course }) {
  const { data } = useWork();
  const e = data.enrollments.find((e) => e.courseId === course.id);
  return (
    <Link href={"/learn/" + course.id} className="course-card panel">
      <CourseCover course={course} />
      <div className="course-card-copy">
        <div className="course-meta">
          <span>
            <BookOpen size={11} />
            {course.lessons.length} lessons
          </span>
          <span>
            <Clock3 size={11} />
            Est. {course.lessons.reduce((a, l) => a + l.minutes, 0)} min
          </span>
        </div>
        <h3>{course.title}</h3>
        <p>{course.description}</p>
        {e ? (
          <div className="course-progress">
            <ProgressBar value={progress(e, course)} color={course.color} />
            <b>{progress(e, course)}%</b>
          </div>
        ) : (
          <Status tone={course.color}>Project-based course</Status>
        )}
        <div className="course-card-cta">
          {e
            ? progress(e, course) === 100
              ? "Review course"
              : "Continue learning"
            : "Explore course"}
          <ArrowRight size={14} />
        </div>
      </div>
    </Link>
  );
}
type Post = {
  id: string;
  author: string;
  body: string;
  createdAt: string;
  mine: boolean;
};
function Community() {
  const { data, notify, open } = useWork();
  const [posts, setPosts] = useState<Post[]>([]);
  const [body, setBody] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [group, setGroup] = useState("general");
  const load = useCallback(
    () =>
      api<{ posts: Post[] }>(
        "/api/portal?view=community&course=" + encodeURIComponent(group),
      ).then((d) => setPosts(d.posts)),
    [group],
  );
  useEffect(() => {
    load().catch((e) => setErr(e.message));
  }, [load]);
  return (
    <div className="community">
      <div className="section-heading">
        <h2>Learning community</h2>
        <select
          className="field-input filter-select"
          aria-label="Learning group"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          <option value="general">General discussion</option>
          {data.courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>
      <section className="panel">
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setErr("");
            try {
              await api("/api/portal", {
                action: "discuss",
                courseId: group,
                body,
                approved: agreed,
              });
              setBody("");
              setAgreed(false);
              await load();
              notify("Your post is shared with the group.");
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Share a question or project reflection
            <textarea
              required
              minLength={5}
              maxLength={3000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="What are you working on?"
              rows={3}
            />
          </label>
          <label className="inline-checkbox">
            <input
              type="checkbox"
              required
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            Share my name and this post with this learning group.
          </label>
          <button className="button primary align-start" disabled={busy}>
            {busy ? (
              <Busy />
            ) : (
              <>
                <Send size={13} />
                Share post
              </>
            )}
          </button>
        </form>
        {err && <p className="form-error">{err}</p>}
      </section>
      {posts.length ? (
        posts.map((p) => (
          <article className="panel community-post" key={p.id}>
            <div className="section-heading">
              <strong>{p.author}</strong>
              <span className="muted">
                {new Date(p.createdAt).toLocaleDateString()}
              </span>
            </div>
            <p className="preserve">{p.body}</p>
            {p.mine && (
              <button
                className="text-link"
                onClick={() =>
                  open(
                    "Remove community post?",
                    <ConfirmAction
                      danger
                      label="Remove post"
                      description="This post will be removed from the shared learning group."
                      run={async () => {
                        await api("/api/portal", {
                          action: "remove-post",
                          id: p.id,
                        });
                        await load();
                      }}
                    />,
                  )
                }
              >
                <Trash2 size={12} />
                Remove
              </button>
            )}
          </article>
        ))
      ) : (
        <div className="panel">
          <Empty
            title="A new conversation starts with you"
            description="There are no posts in this group yet. Share a useful question or a project reflection."
          />
        </div>
      )}
    </div>
  );
}
export function Academy({ tab = "my-learning" }: { tab?: string }) {
  const { data } = useWork();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("All categories");
  const complete = data.enrollments.reduce((n, e) => n + e.completed.length, 0);
  const list = data.courses.filter(
    (c) =>
      (tab === "library" ||
        data.enrollments.some((e) => e.courseId === c.id)) &&
      c.title.toLowerCase().includes(q.toLowerCase()) &&
      (category === "All categories" || category === c.category),
  );
  return (
    <div className="inner-page">
      <div className="product-hero purple">
        <Image
          width={480}
          height={480}
          sizes="(max-width:760px) 150px, 300px"
          src="/images/academy.webp"
          alt="Violet glass graduation cap and books"
        />
        <div className="eyebrow">NEXORA LEARN</div>
        <h1>Learning Academy</h1>
        <p>Learn by doing. Build something that matters.</p>
        <Link className="button secondary" href="/learn/library">
          <BookOpen size={14} />
          Explore course library
        </Link>
      </div>
      <div className="metrics-grid learning-metrics">
        <Metric
          label="Enrolled courses"
          value={String(data.enrollments.length)}
          detail="In your learning workspace"
          icon={GraduationCap}
        />
        <Metric
          label="Completed lessons"
          value={String(complete)}
          detail="Knowledge checks passed"
          icon={CheckCheck}
          color="green"
        />
        <Metric
          label="Learning streak"
          value={`${getStreak(data.enrollments)} days`}
          detail="Consecutive days with lesson completions"
          icon={Flame}
          color="amber"
        />
        <Metric
          label="Daily goal"
          value={`${data.profile.prefs.goal} lessons`}
          detail="Adjust in workspace settings"
          icon={Target}
          color="blue"
        />
      </div>
      <div className="product-tabs">
        <Link className={tab === "my-learning" ? "active" : ""} href="/learn">
          My learning
        </Link>
        <Link
          className={tab === "library" ? "active" : ""}
          href="/learn/library"
        >
          Course library
        </Link>
        <Link
          className={tab === "community" ? "active" : ""}
          href="/learn/community"
        >
          Community
        </Link>
      </div>
      {tab === "community" ? (
        <Community />
      ) : (
        <>
          <div className="table-tools">
            <div>
              <h2 className="subheading">
                {tab === "library" ? "Explore courses" : "Continue learning"}
              </h2>
              <p className="section-description">
                {tab === "library"
                  ? "Focused lessons, knowledge checks, and real projects."
                  : "Pick up where you left off."}
              </p>
            </div>
            <div className="search-field">
              <Search size={14} />
              <input
                aria-label="Search courses"
                placeholder="Find a course…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            {tab === "library" && (
              <select
                className="field-input filter-select"
                value={category}
                aria-label="Course category"
                onChange={(e) => setCategory(e.target.value)}
              >
                <option>All categories</option>
                {[...new Set(data.courses.map((c) => c.category))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
          </div>
          <div className="course-grid">
            {list.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
          {!list.length && (
            <div className="panel">
              <Empty
                title={
                  q ? "No courses found" : "Choose your first learning project"
                }
                description={
                  q
                    ? "Try another course title."
                    : "Browse the course library and enroll to start tracking your progress."
                }
              >
                <Link className="button primary" href="/learn/library">
                  Browse course library
                </Link>
              </Empty>
            </div>
          )}
          {tab === "my-learning" &&
            data.courses.filter(
              (c) => !data.enrollments.some((e) => e.courseId === c.id),
            ).length > 0 && (
              <>
                <div className="section-heading section-space">
                  <h2>Explore next</h2>
                  <Link className="text-link" href="/learn/library">
                    All courses
                    <ArrowUpRight size={13} />
                  </Link>
                </div>
                <div className="course-grid">
                  {data.courses
                    .filter(
                      (c) => !data.enrollments.some((e) => e.courseId === c.id),
                    )
                    .slice(0, 3)
                    .map((c) => (
                      <CourseCard key={c.id} course={c} />
                    ))}
                </div>
              </>
            )}
        </>
      )}
    </div>
  );
}
function LessonPractice({
  course,
  lesson,
  done,
  onNext,
}: {
  course: Course;
  lesson: Lesson;
  done: boolean;
  onNext: () => void;
}) {
  const { mutate } = useWork();
  const [submission, setSubmission] = useState("");
  const [answer, setAnswer] = useState(-1);
  const [hint, setHint] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="lesson-practice">
      <div className="lesson-block">
        <div className="eyebrow">PRACTICAL EXERCISE</div>
        <h3>Put it into practice</h3>
        <p>{lesson.exercise}</p>
        {!done && (
          <label className="field-label">
            Your response
            <textarea
              className="field-input"
              rows={4}
              minLength={15}
              maxLength={5000}
              value={submission}
              onChange={(e) => setSubmission(e.target.value)}
              placeholder="Describe your solution or paste your work…"
            />
          </label>
        )}
      </div>
      <div className="lesson-block">
        <div className="eyebrow">KNOWLEDGE CHECK</div>
        <h3>{lesson.question}</h3>
        <fieldset className="quiz-options" disabled={done}>
          <legend className="sr-only">Choose an answer</legend>
          {lesson.options.map((o, i) => (
            <label
              key={o}
              className={
                (done ? i === lesson.answer : answer === i) ? "selected" : ""
              }
            >
              <input
                type="radio"
                name={"quiz-" + lesson.id}
                checked={done ? i === lesson.answer : answer === i}
                onChange={() => setAnswer(i)}
              />
              {o}
            </label>
          ))}
        </fieldset>
        {!done && (
          <button className="text-link" onClick={() => setHint(!hint)}>
            <Lightbulb size={13} />
            {hint ? "Hide hint" : "Show me a hint"}
          </button>
        )}
        {hint && <p className="hint-box">{lesson.hint}</p>}
      </div>
      {err && (
        <div role="alert" className="form-error">
          {err}
        </div>
      )}
      <div className="lesson-controls">
        {done ? (
          <>
            <Status tone="green">
              <Check size={12} />
              Lesson completed
            </Status>
            <button className="button primary" onClick={onNext}>
              Continue
              <ArrowRight size={14} />
            </button>
          </>
        ) : (
          <button
            className="button primary"
            disabled={busy}
            onClick={async () => {
              setErr("");
              if (answer === -1) {
                setErr("Choose an answer to the knowledge check.");
                return;
              }
              if (submission.trim().length < 15) {
                setErr(
                  "Add at least 15 characters to your practical response.",
                );
                return;
              }
              setBusy(true);
              try {
                await mutate(
                  {
                    action: "complete-lesson",
                    courseId: course.id,
                    lessonId: lesson.id,
                    answer,
                    submission,
                  },
                  "Knowledge check passed. Lesson completed!",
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
                <CheckCheck size={15} />
                Submit & complete lesson
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
function LearningRecord({ course }: { course: Course }) {
  const { data } = useWork();
  const e = data.enrollments.find((e) => e.courseId === course.id);
  if (!e || !course.lessons.every((l) => e.completed.includes(l.id)))
    return (
      <p className="dialog-copy">
        Finish each lesson’s exercise and knowledge check before generating a
        completion record.
      </p>
    );
  return (
    <div className="invoice learning-record">
      <div className="eyebrow">NEXORA LEARNING ACADEMY</div>
      <h2>Learning record</h2>
      <p className="muted">Record of course completion</p>
      <div className="record-learner">
        <GraduationCap size={25} />
        <div>
          <strong>{data.profile.name}</strong>
          <p>{course.title}</p>
        </div>
      </div>
      <p className="dialog-copy">
        Completed {course.lessons.length} lesson exercises and knowledge checks.
        This records in-platform learning activity, not an accredited
        qualification or independent skills certification.
      </p>
      {course.lessons.map((l) => (
        <div className="record-lesson" key={l.id}>
          <Check size={13} />
          {l.title}
        </div>
      ))}
      <p className="field-hint">
        Last completion:{" "}
        {new Date(e.activity[e.activity.length - 1]).toLocaleDateString(
          "en-US",
          { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" },
        )}{" "}
        (UTC).
      </p>
      <div className="form-actions no-print">
        <button className="button primary" onClick={() => window.print()}>
          <Download size={14} />
          Print / save record
        </button>
      </div>
    </div>
  );
}
export function CoursePage({ id }: { id: string }) {
  const { data, mutate, notify, open } = useWork();
  const edit = useEditor();
  const course = data.courses.find((c) => c.id === id);
  const enrollment = data.enrollments.find((e) => e.courseId === id);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!course)
    return (
      <Empty
        title="Course not available"
        description="This course is not part of the current published catalog."
      >
        <Link className="button secondary" href="/learn/library">
          Back to courses
        </Link>
      </Empty>
    );
  const current =
    course.lessons.find((l) => l.id === selected) ||
    course.lessons.find((l) => !enrollment?.completed.includes(l.id)) ||
    course.lessons[0];
  const percent = progress(enrollment, course);
  const project = () =>
    edit("project", undefined, {
      title: course.title + " project",
      body:
        course.project +
        "\n\nUse your lesson exercises as the starting point for your project.",
      category: "Learning",
      meta: {
        courseId: course.id,
        progress: 0,
        milestones:
          "Define the project brief\nComplete a working draft\nTest and reflect",
      },
    });
  return (
    <div className="inner-page">
      <Link href="/learn" className="back-link">
        <ChevronLeft size={14} />
        Learning Academy
      </Link>
      <PageHeading
        eyebrow={course.category.toUpperCase()}
        title={course.title}
        description={course.description}
        action={
          <Status tone={percent === 100 ? "green" : "purple"}>
            {percent === 100
              ? "Course completed"
              : enrollment
                ? "Enrolled"
                : "Course preview"}
          </Status>
        }
      />
      {percent === 100 && (
        <div className="enroll-banner">
          <CheckCheck size={22} className="text-green" />
          <div>
            <strong>Course completed</strong>
            <p>Your practical responses and knowledge checks are saved.</p>
          </div>
          <button
            className="button secondary small"
            onClick={() =>
              open("Course learning record", <LearningRecord course={course} />)
            }
          >
            <Download size={13} />
            View learning record
          </button>
        </div>
      )}
      {!enrollment && (
        <div className="enroll-banner">
          <CourseArt course={course} />
          <div>
            <strong>Start your learning project</strong>
            <p>
              {course.lessons.length} lessons · Practical exercises · Knowledge
              checks
            </p>
          </div>
          <button
            disabled={busy}
            className="button primary"
            onClick={async () => {
              setBusy(true);
              try {
                await mutate(
                  { action: "enroll", courseId: course.id },
                  "You’re enrolled. Start your first lesson.",
                );
              } catch (e) {
                notify((e as Error).message, true);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? (
              <Busy label="Enrolling…" />
            ) : (
              <>
                Enroll for free
                <ArrowRight size={14} />
              </>
            )}
          </button>
        </div>
      )}
      <div className="lesson-layout">
        <aside className="panel curriculum">
          <h2>Course curriculum</h2>
          <div className="course-progress">
            <ProgressBar value={percent} />
            <b>{percent}%</b>
          </div>
          {course.lessons.map((l, i) => (
            <button
              className={
                "curriculum-item " + (current.id === l.id ? "active" : "")
              }
              onClick={() => setSelected(l.id)}
              key={l.id}
            >
              <span>
                {enrollment?.completed.includes(l.id) ? (
                  <Check size={12} />
                ) : (
                  String(i + 1).padStart(2, "0")
                )}
              </span>
              <div>
                <strong>{l.title}</strong>
                <small>Est. {l.minutes} min</small>
              </div>
            </button>
          ))}
          <div className="course-project">
            <FolderClosed size={18} className="text-purple" />
            <h3>Practice project</h3>
            <p>{course.project}</p>
            <button className="text-link" onClick={project}>
              Create project
              <ArrowRight size={13} />
            </button>
          </div>
        </aside>
        <article className="panel lesson-content">
          <div className="lesson-kicker">
            <span className="eyebrow">
              LESSON{" "}
              {String(course.lessons.indexOf(current) + 1).padStart(2, "0")}
            </span>
            <span>
              <Clock3 size={12} />
              Est. {current.minutes} min
            </span>
          </div>
          <h2>{current.title}</h2>
          <p className="lesson-explanation">{current.explanation}</p>
          <div className="example-box">
            <span>WORKED EXAMPLE</span>
            <pre>{current.example}</pre>
          </div>
          {data.liveAI ? (
            <Link
              className="text-link"
              href={
                "/assistant?scope=learning&lesson=" +
                encodeURIComponent(current.id)
              }
            >
              <Sparkles size={13} />
              Ask your AI tutor
              <ArrowUpRight size={12} />
            </Link>
          ) : (
            <details className="course-hint">
              <summary>
                <Lightbulb size={13} />
                Read the lesson hint
              </summary>
              <p>{current.hint}</p>
            </details>
          )}
          {enrollment ? (
            <LessonPractice
              key={current.id}
              course={course}
              lesson={current}
              done={enrollment.completed.includes(current.id)}
              onNext={() => {
                const next =
                  course.lessons[course.lessons.indexOf(current) + 1];
                if (next) {
                  setSelected(next.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else project();
              }}
            />
          ) : (
            <div className="preview-note">
              <BookOpen size={16} />
              Enroll above to submit practical exercises and track your
              progress.
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
