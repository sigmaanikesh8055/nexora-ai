"use client";
import Image from "next/image";
import Link from "next/link";
import { Waypoints } from "lucide-react";
import { ScanLine } from "lucide-react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  GraduationCap,
  Layers3,
  ShieldCheck,
  BookOpen,
  Database,
  Search,
  FolderKanban,
} from "lucide-react";
import type { PublicCourse } from "@/server/public-catalog";
import { useApp } from "./provider";
import { CourseArt, CourseCover } from "./ui";
import { useState } from "react";
import { ProductDirectory, directory } from "./product-directory";
import { GettingStarted } from "./platform-shell";
import {
  ChartNoAxesColumnIncreasing,
  ListTree,
  ChevronRight,
  LayoutGrid,
} from "lucide-react";
function CatalogMix({ catalog }: { catalog: PublicCourse[] }) {
  const [unit, setUnit] = useState<"Courses" | "Lessons">("Courses");
  const groups = [
    { name: "Technology", color: "var(--chart-mint)", value: 0 },
    { name: "Business", color: "var(--chart-violet)", value: 0 },
    { name: "Design & media", color: "var(--chart-blue)", value: 0 },
  ];
  for (const c of catalog) {
    const group = /design|video|media|editing/i.test(c.category)
      ? 2
      : /business|finance|financial|market|entrepreneur/i.test(c.category)
        ? 1
        : 0;
    groups[group].value += unit === "Courses" ? 1 : c.lessonCount;
  }
  const total = groups.reduce((v, g) => v + g.value, 0);
  let start = 0;
  const circumference = 2 * Math.PI * 43;
  return (
    <section className="panel catalog-mix">
      <div className="panel-heading">
        <h2>
          <span className="section-symbol">
            <ChartNoAxesColumnIncreasing size={17} />
          </span>
          Catalog overview
        </h2>
        <div className="small-select">
          <select
            value={unit}
            aria-label="Catalog chart measure"
            onChange={(e) => setUnit(e.target.value as typeof unit)}
          >
            <option>Courses</option>
            <option>Lessons</option>
          </select>
          <ChevronDown size={11} />
        </div>
      </div>
      <div className="catalog-mix-body">
        <div className="catalog-ring">
          <svg viewBox="0 0 106 106" aria-hidden="true">
            <circle
              cx="53"
              cy="53"
              r="43"
              fill="none"
              stroke="var(--surface3)"
              strokeWidth="10"
            />
            {groups.map((g) => {
              const portion = total ? (g.value / total) * circumference : 0;
              const offset = start;
              start += portion;
              return !portion ? null : (
                <circle
                  key={g.name}
                  cx="53"
                  cy="53"
                  r="43"
                  fill="none"
                  stroke={g.color}
                  strokeWidth="10"
                  strokeDasharray={`${Math.max(0, portion - 3)} ${circumference - Math.max(0, portion - 3)}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 53 53)"
                />
              );
            })}
          </svg>
          <div>
            <strong>{total}</strong>
            <span>{unit.toLowerCase()}</span>
          </div>
        </div>
        <ul>
          {groups.map((g) => (
            <li key={g.name}>
              <i style={{ background: g.color }} />
              {g.name}
              <strong>{g.value}</strong>
            </li>
          ))}
        </ul>
      </div>
      <div className="catalog-mix-foot">
        <Database size={12} />
        Source: published course library
      </div>
    </section>
  );
}
export function Welcome({ catalog }: { catalog: PublicCourse[] }) {
  const { data, open } = useApp();
  const selected = ["design", "web", "automation"]
    .map((id) => catalog.find((c) => c.id === id))
    .filter((c): c is PublicCourse => !!c);
  const lessons = catalog.reduce((v, c) => v + c.lessonCount, 0);
  return (
    <div className="overview-page">
      <div className="overview-title">
        <div>
          <div className="overview-brow">
            <span />
            PLATFORM EXPLORER
          </div>
          <h1>Platform overview</h1>
          <p>Your starting point for a connected way of working.</p>
        </div>
        <div className="overview-entry-actions">
          <Link className="start-here-link" href="/start">
            <Waypoints size={13} />
            Start here
            <ArrowRight size={12} />
          </Link>
          <button
            className="guide-button"
            onClick={() => open("Getting started", <GettingStarted />)}
          >
            <BookOpen size={14} />
            Quick guide
            <ArrowUpRight size={12} />
          </button>
        </div>
      </div>
      <section className="signal-panel" aria-labelledby="platform-heading">
        <div className="signal-hero">
          <div className="signal-image" aria-hidden="true">
            <Image
              src="/images/nexora-signal.webp"
              alt=""
              width={1400}
              height={700}
              sizes="(max-width:760px) 340px, (max-width:1200px) 540px, 760px"
              loading="eager"
              fetchPriority="high"
            />
          </div>
          <div className="signal-copy">
            <div className="signal-label">
              <span className="signal-dot" />
              THE NEXORA ECOSYSTEM
            </div>
            <h2 id="platform-heading">
              Your work.
              <br />
              <em>Better connected.</em>
            </h2>
            <p>
              Business, learning, and personal productivity.
              <br className="desktop-line" /> Brought together in one private
              workspace.
            </p>
            <div className="signal-actions">
              <Link
                className="mint-button"
                href={data ? "/dashboard" : "/signup"}
              >
                {data ? "Open workspace" : "Create workspace"}
                <ArrowRight size={14} />
              </Link>
              <a className="signal-secondary" href="#workspaces">
                Explore workspaces
                <ChevronDown size={13} />
              </a>
            </div>
          </div>
          <div className="signal-caption" aria-hidden="true">
            <span />
            FIG. 01 &nbsp; / &nbsp; NEXORA CORE
          </div>
        </div>
        <div className="overview-stats">
          <div>
            <span className="stat-symbol mint">
              <Layers3 size={16} />
            </span>
            <strong>{directory.length}</strong>
            <span>Workspaces</span>
          </div>
          <div>
            <span className="stat-symbol lilac">
              <GraduationCap size={17} />
            </span>
            <strong>{catalog.length}</strong>
            <span>Courses</span>
          </div>
          <div>
            <span className="stat-symbol sky">
              <BookOpen size={16} />
            </span>
            <strong>{lessons}</strong>
            <span>Practical lessons</span>
          </div>
          <div className="private-fact">
            <ShieldCheck size={15} />
            <span>Private by default</span>
          </div>
        </div>
      </section>
      <section id="workspaces" className="overview-directory">
        <div className="directory-heading">
          <div>
            <h2>Explore workspaces</h2>
            <span className="count-label">{directory.length}</span>
          </div>
          <Link className="text-link" href="/features">
            View all features
            <ArrowRight size={13} />
          </Link>
        </div>
        <ProductDirectory />
      </section>
      <section className="intelligence-cta" aria-label="Nexora Intelligence">
        <span className="icon-tile green">
          <ScanLine size={18} />
        </span>
        <div>
          <h3>Nexora Intelligence</h3>
          <p>
            Workspace-aware answers, traceable calculations, and actions you
            approve.
          </p>
        </div>
        <Link href="/personal-assistant" className="text-link">
          Explore intelligence
          <ArrowUpRight size={13} />
        </Link>
      </section>
      <div className="overview-bottom">
        <section className="panel academy-preview">
          <div className="panel-heading">
            <h2>
              <span className="section-symbol lilac">
                <BookOpen size={16} />
              </span>
              From the academy
            </h2>
            <Link className="text-link" href="/courses">
              Browse library
              <ArrowUpRight size={12} />
            </Link>
          </div>
          <p className="panel-description">Practical courses. Real projects.</p>
          {(selected.length ? selected : catalog.slice(0, 3)).map((c) => (
            <Link
              className="preview-course"
              key={c.id}
              href={"/courses/" + c.id}
            >
              <CourseArt course={c} />
              <div>
                <strong>{c.title}</strong>
                <span>{c.category}</span>
              </div>
              <small>{c.lessonCount} lessons</small>
              <ChevronRight size={13} />
            </Link>
          ))}
          {!catalog.length && (
            <p className="muted">No courses are currently published.</p>
          )}
        </section>
        <CatalogMix catalog={catalog} />
      </div>
    </div>
  );
}
export function PublicLibrary({
  catalog,
  courseId,
}: {
  catalog: PublicCourse[];
  courseId?: string;
}) {
  const { data } = useApp();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All subjects");
  const [view, setView] = useState<"grid" | "list">("grid");
  const c = catalog.find((x) => x.id === courseId);
  if (c)
    return (
      <article className="catalog-detail">
        <Link className="back-link" href="/courses">
          ← Course library
        </Link>
        <div className={"catalog-banner " + c.color}>
          <CourseArt course={c} large />
          <div>
            <div className="section-kicker">
              NEXORA ACADEMY / {c.category.toUpperCase()}
            </div>
            <h1>{c.title}</h1>
            <p>{c.description}</p>
          </div>
        </div>
        <div className="course-fact-strip">
          <span>
            <BookOpen size={15} />
            {c.lessonCount} published lessons
          </span>
          <span>
            <FolderKanban size={15} />
            Practical project
          </span>
        </div>
        <section className="panel public-project-brief">
          <div className="eyebrow">PROJECT BRIEF</div>
          <h2>What you’ll build</h2>
          <p>{c.project}</p>
          <p className="field-hint">
            Read explanations, submit your exercises, and complete each
            knowledge check. Progress starts only when you enroll and do the
            work.
          </p>
          <Link
            className="platform-primary"
            href={
              data
                ? "/learn/" + c.id
                : "/login?next=" + encodeURIComponent("/learn/" + c.id)
            }
          >
            {data ? "Open course" : "Sign in to start learning"}
            <ArrowRight size={14} />
          </Link>
        </section>
      </article>
    );
  const list = catalog.filter(
    (c) =>
      (category === "All subjects" || c.category === category) &&
      (c.title + " " + c.description)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="public-library-page">
      <div className="section-kicker">
        <i />
        NEXORA ACADEMY
      </div>
      <h1>
        Course library<span>.</span>
      </h1>
      <p>
        Browse the published curriculum. Sign in when you’re ready to start a
        project.
      </p>
      <div className="catalog-toolbar">
        <div className="search-field">
          <Search size={15} />
          <input
            aria-label="Search published courses"
            placeholder="Find a course…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="field-input filter-select"
          aria-label="Filter course subject"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option>All subjects</option>
          {[...new Set(catalog.map((c) => c.category))].sort().map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span>{list.length} courses</span>
        <div className="layout-choices" aria-label="Course layout">
          <button
            type="button"
            aria-pressed={view === "grid"}
            aria-label="Grid view"
            title="Grid view"
            onClick={() => setView("grid")}
          >
            <LayoutGrid size={14} />
          </button>
          <button
            type="button"
            aria-pressed={view === "list"}
            aria-label="List view"
            title="List view"
            onClick={() => setView("list")}
          >
            <ListTree size={14} />
          </button>
        </div>
      </div>
      <div
        className={
          "course-grid " + (view === "list" ? "catalog-list-view" : "")
        }
      >
        {list.map((c) => (
          <Link
            className="course-card panel"
            href={"/courses/" + c.id}
            key={c.id}
          >
            <CourseCover course={c} />
            <div className="course-card-copy">
              <div className="course-meta">
                <BookOpen size={12} />
                {c.lessonCount} lessons
              </div>
              <h3>{c.title}</h3>
              <p>{c.description}</p>
              <div className="course-card-cta">
                View course
                <ArrowRight size={13} />
              </div>
            </div>
          </Link>
        ))}
      </div>
      {!list.length && (
        <div className="empty-state">
          <BookOpen size={22} />
          <h3>No matching courses</h3>
          <p>Try another title or subject.</p>
          <button
            className="button secondary"
            onClick={() => {
              setQuery("");
              setCategory("All subjects");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  );
}
