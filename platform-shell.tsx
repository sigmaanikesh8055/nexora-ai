"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  BookOpen,
  Sparkles,
  Search,
  ChevronsUpDown,
  LayoutDashboard,
  Layers3,
  ArrowRight,
  ArrowUpRight,
  HelpCircle,
  Globe2,
  CreditCard,
  Info,
  Library,
  CornerDownLeft,
  Check,
  Waypoints,
  Boxes,
  UserRound,
  Compass,
  Download,
} from "lucide-react";
import { useApp } from "./provider";
import { directory } from "./product-directory";
import { NavigationFrame } from "./navigation-frame";
import type { PublicCourse } from "@/server/public-catalog";
const sections = [
  {
    label: "PLATFORM",
    items: [
      { title: "Overview", href: "/home", icon: LayoutDashboard, tone: "" },
      {
        title: "Intelligence",
        href: "/assistant",
        icon: Sparkles,
        tone: "green",
      },
      { title: "Features", href: "/features", icon: Layers3, tone: "" },
    ],
  },
  {
    label: "WORKSPACES",
    items: directory.map((p) => ({
      title: p.name,
      href: p.publicHref,
      icon: p.icon,
      tone: p.tone,
    })),
  },
  {
    label: "RESOURCES",
    items: [
      { title: "Start here", href: "/start", icon: Compass, tone: "" },
      { title: "Course library", href: "/courses", icon: Library, tone: "" },
      {
        title: "Plans & pricing",
        href: "/pricing",
        icon: CreditCard,
        tone: "",
      },
      { title: "Install app", href: "/install", icon: Download, tone: "" },
      { title: "About Nexora", href: "/about", icon: Info, tone: "" },
    ],
  },
];
const all = sections.flatMap((s) => s.items);
const names: Record<string, string> = {
  home: "Overview",
  start: "Start here",
  install: "Install app",
  features: "Features",
  "business-os": "Business OS",
  "learning-academy": "Learning Academy",
  "personal-assistant": "Personal AI",
  courses: "Course library",
  pricing: "Plans & pricing",
  about: "About Nexora",
  contact: "Help & support",
  privacy: "Privacy policy",
  terms: "Terms of service",
};
function PlatformSearch({ catalog }: { catalog: PublicCourse[] }) {
  const { close } = useApp();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [highlight, setHighlight] = useState(0);
  const options = [
    ...all.map((n) => ({
      title: n.title,
      href: n.href,
      icon: n.icon,
      type: "Platform page",
    })),
    ...catalog.map((c) => ({
      title: c.title,
      href: "/courses/" + c.id,
      icon: BookOpen,
      type: c.category,
    })),
    {
      title: "Help & support",
      href: "/contact",
      icon: HelpCircle,
      type: "Resources",
    },
  ]
    .filter((i) =>
      (i.title + " " + i.type).toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, q ? 12 : 7);
  const go = (href: string) => {
    close();
    router.push(href);
  };
  return (
    <div className="command-palette">
      <div className="search-field">
        <Search size={17} />
        <input
          data-initial-focus
          value={q}
          placeholder={
            catalog.length
              ? "Search pages, workspaces, or courses…"
              : "Search platform pages and workspaces…"
          }
          aria-label="Search platform directory"
          onChange={(e) => {
            setQ(e.target.value);
            setHighlight(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlight((v) => Math.min(options.length - 1, v + 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlight((v) => Math.max(0, v - 1));
            }
            if (e.key === "Enter" && options[highlight])
              go(options[highlight].href);
          }}
        />
      </div>
      <p className="eyebrow">{q ? "Search results" : "Quick navigation"}</p>
      <div className="palette-list">
        {options.map((n, i) => (
          <button
            key={n.href}
            className={i === highlight ? "selected" : ""}
            onMouseEnter={() => setHighlight(i)}
            onClick={() => go(n.href)}
          >
            <n.icon size={17} />
            <span>
              {n.title}
              <small>{n.type}</small>
            </span>
            <CornerDownLeft size={12} />
          </button>
        ))}
        {!options.length && (
          <div className="empty-state">
            <Search size={22} />
            <h3>No results for “{q}”</h3>
            <p>
              Try a subject or workspace name, or browse the published catalog.
            </p>
            <button
              className="button secondary small"
              onClick={() => go("/courses")}
            >
              Browse courses
              <ArrowRight size={13} />
            </button>
          </div>
        )}
      </div>
      <div className="palette-footer">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> Navigate
        </span>
        <span>
          <kbd>↵</kbd> Open
        </span>
        <span>
          <kbd>esc</kbd> Close
        </span>
      </div>
    </div>
  );
}
export function GettingStarted() {
  const { close, data } = useApp();
  return (
    <div className="getting-started">
      <p className="dialog-copy">
        Choose a starting point. Your private workspace begins with your own
        records.
      </p>
      {[
        {
          title: "Explore a workspace",
          desc: "See the tools included in each product.",
          href: "/features",
          icon: Boxes,
        },
        {
          title: "Find your first course",
          desc: "Browse the published curriculum and project briefs.",
          href: "/courses",
          icon: BookOpen,
        },
        {
          title: data ? "Open your dashboard" : "Create your account",
          desc: "Choose your products and personalize your workspace.",
          href: data ? "/dashboard" : "/signup",
          icon: UserRound,
        },
      ].map((n, i) => (
        <Link onClick={close} href={n.href} className="guide-step" key={n.href}>
          <span>{String(i + 1).padStart(2, "0")}</span>
          <div>
            <strong>{n.title}</strong>
            <p>{n.desc}</p>
          </div>
          <ArrowUpRight size={15} />
        </Link>
      ))}
    </div>
  );
}
export function PlatformShell({
  children,
  page,
  catalog,
  courseId,
}: {
  children: ReactNode;
  page: string;
  catalog: PublicCourse[];
  courseId?: string;
}) {
  const { data, open, close } = useApp();
  const path = usePathname();
  const course = catalog.find((c) => c.id === courseId);
  return (
    <NavigationFrame
      title={names[page] || "Overview"}
      detail={course?.title}
      pageClass={page === "home" ? "is-overview" : "is-interior"}
      search={() =>
        open("Search platform", <PlatformSearch catalog={catalog} />)
      }
      switcher={
        <button
          type="button"
          className="platform-switcher"
          aria-label="Choose workspace"
          onClick={() =>
            open(
              "Workspace directory",
              <>
                <div className="switcher-current">
                  <span className="switcher-mark">
                    <Boxes size={19} />
                  </span>
                  <div>
                    <strong>Nexora Platform</strong>
                    <p>Public platform directory</p>
                  </div>
                  <Check size={16} />
                </div>
                {directory.map((p) => (
                  <Link
                    className="picker-link"
                    href={p.publicHref}
                    onClick={close}
                    key={p.id}
                  >
                    <span className={"icon-tile " + p.tone}>
                      <p.icon size={16} />
                    </span>
                    {p.name}
                    <ArrowUpRight size={13} />
                  </Link>
                ))}
                <div className="form-actions">
                  <Link
                    href={data ? "/dashboard" : "/login"}
                    className="button primary"
                    onClick={close}
                  >
                    {data ? "Open my dashboard" : "Sign in to your workspace"}
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </>,
            )
          }
        >
          <span className="switcher-mark">
            <Boxes size={19} />
          </span>
          <span className="switcher-copy">
            <strong>Nexora Platform</strong>
            <small>Platform explorer</small>
          </span>
          <ChevronsUpDown size={13} />
        </button>
      }
      navigation={sections.map((s) => (
        <div className="rail-section" key={s.label}>
          <p>{s.label}</p>
          {s.items.map((n) => {
            const active =
              path === n.href ||
              (page === "home" && n.href === "/home") ||
              (n.href === "/courses" && page === "courses");
            return (
              <Link
                key={n.href}
                href={n.href}
                className={"rail-link " + (active ? "active" : "")}
                aria-current={active ? "page" : undefined}
                title={n.title}
              >
                <n.icon
                  size={17}
                  strokeWidth={1.65}
                  className={n.tone ? "text-" + n.tone : ""}
                />
                <span>{n.title}</span>
                {active && <i />}
              </Link>
            );
          })}
        </div>
      ))}
      bottom={
        <>
          <div className="rail-access">
            <span className="access-mark">
              <Waypoints size={18} />
            </span>
            <strong className="rail-access-title">
              {data ? "Your workspace" : "A space of your own"}
            </strong>
            <p>
              {data
                ? "Return to your private dashboard and saved work."
                : "Connect your tools in a private Nexora workspace."}
            </p>
            <Link href={data ? "/dashboard" : "/signup"}>
              {data ? "Open dashboard" : "Create an account"}
              <ArrowUpRight size={13} />
            </Link>
          </div>
          <Link
            href="/contact"
            className={"rail-link " + (page === "contact" ? "active" : "")}
            title="Help & support"
          >
            <HelpCircle size={16} />
            <span>Help & support</span>
            <ArrowUpRight size={11} className="rail-external" />
          </Link>
        </>
      }
      identity={
        <div className="rail-scope">
          <span className="scope-orbit">
            <Globe2 size={16} />
          </span>
          <div>
            <strong>Platform explorer</strong>
            <small>Public access</small>
          </div>
          <span className="scope-dot" />
        </div>
      }
      account={
        <Link className="toolbar-login" href={data ? "/dashboard" : "/login"}>
          {data ? "Workspace" : "Sign in"}
          <ArrowRight size={13} />
        </Link>
      }
    >
      {children}
    </NavigationFrame>
  );
}
