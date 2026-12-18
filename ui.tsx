"use client";
import { useEffect, useRef, type ReactNode } from "react";
import {
  X,
  Boxes,
  Workflow,
  Code2,
  ChartNoAxesCombined,
  Megaphone,
  Database,
  Sparkles,
  Check,
  LoaderCircle,
} from "lucide-react";
import type { Course } from "@/lib/types";
export function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className={"brand " + (small ? "brand-small" : "")}>
      <svg
        className="brand-mark"
        width="35"
        height="34"
        viewBox="0 0 38 37"
        fill="none"
        aria-hidden="true"
      >
        <path d="M2 30.5 14.7 6h8.1L10.1 30.5z" fill="#9cebc5" />
        <path d="m15.4 6 9.7 17.8-4.2 8.1-9.7-17.8z" fill="#58bc91" />
        <path d="M20.5 31.9 33.9 6h-8.2L12.4 31.9z" fill="#c1f8df" />
        <path d="m8.6 30.5 4.4-8.4 5.2 9.8h-7.3z" fill="#83d5ac" />
      </svg>
      {!small && (
        <>
          <strong>NEXORA</strong>
          <span className="brand-ai">AI</span>
        </>
      )}
    </span>
  );
}
export function DialogFrame({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const node = useRef<HTMLDivElement>(null);
  const onClose = useRef(close);
  useEffect(() => {
    onClose.current = close;
  }, [close]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focus = () => {
      const root = node.current;
      if (!root) return;
      const field =
        root.querySelector<HTMLElement>("[data-initial-focus]") ||
        root.querySelector<HTMLElement>(
          '.modal-body input:not([type="checkbox"]):not([type="hidden"]):not(:disabled),.modal-body textarea:not(:disabled),.modal-body select:not(:disabled)',
        ) ||
        root.querySelector<HTMLElement>(
          ".modal-body a[href],.modal-body button:not(:disabled),button",
        );
      field?.focus({ preventScroll: true });
    };
    const timer = setTimeout(focus, 50);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose.current();
      }
      if (e.key === "Tab" && node.current) {
        const els = [
          ...node.current.querySelectorAll<HTMLElement>(
            'a[href],button:not(:disabled),input:not(:disabled),textarea,select,[tabindex="0"]',
          ),
        ].filter((x) => x.offsetParent !== null);
        if (!els.length) return;
        if (e.shiftKey && document.activeElement === els[0]) {
          e.preventDefault();
          els.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === els.at(-1)) {
          e.preventDefault();
          els[0].focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", key);
      document.body.style.overflow = old;
      prev?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={node}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby="dialog-title"
        className={"modal " + (wide ? "modal-wide" : "")}
      >
        <div className="modal-heading">
          <h2 id="dialog-title">{title}</h2>
          <button
            className="icon-button"
            onClick={close}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
export function CourseArt({
  course,
  large = false,
}: {
  course: Pick<Course, "color" | "icon">;
  large?: boolean;
}) {
  const Icon =
    (
      {
        workflow: Workflow,
        code: Code2,
        finance: ChartNoAxesCombined,
        marketing: Megaphone,
        data: Database,
      } as Record<string, typeof Workflow>
    )[course.icon] || Sparkles;
  return (
    <div
      className={`course-art ${course.color} ${large ? "large" : ""}`}
      aria-hidden="true"
    >
      {course.icon === "figma" ? (
        <svg viewBox="0 0 36 48" className="figma-art">
          <path d="M10 47a8 8 0 0 0 8-8v-8h-8a8 8 0 0 0 0 16" fill="#69dbc4" />
          <path d="M2 23a8 8 0 0 1 8-8h8v16h-8a8 8 0 0 1-8-8" fill="#bd98ff" />
          <path d="M2 7a8 8 0 0 1 8-8h8v16h-8a8 8 0 0 1-8-8" fill="#fa826b" />
          <path d="M18-1h8a8 8 0 0 1 0 16h-8z" fill="#ffafa3" />
          <circle cx="26" cy="23" r="8" fill="#71b6ff" />
        </svg>
      ) : (
        <Icon size={large ? 44 : 26} strokeWidth={1.35} />
      )}
    </div>
  );
}
export function CourseCover({
  course,
}: {
  course: Pick<Course, "color" | "icon" | "category">;
}) {
  return (
    <div className={"course-visual " + course.color}>
      <svg
        viewBox="0 0 400 126"
        preserveAspectRatio="xMidYMid slice"
        className="course-contours"
        aria-hidden="true"
      >
        {Array.from({ length: 17 }, (_, i) => (
          <path
            key={i}
            d={`M${-115 + i * 13},145 C${60 + i * 6},${22 + i * 2} ${248 + i * 3},${188 - i * 7} ${440 + i * 2},${-50 + i * 5}`}
            fill="none"
            stroke="currentColor"
            strokeWidth=".8"
          />
        ))}
      </svg>
      <CourseArt course={course} large />
      <span>{course.category}</span>
    </div>
  );
}
export function Empty({
  title,
  description,
  children,
  icon: Icon = Boxes,
}: {
  title: string;
  description: string;
  children?: ReactNode;
  icon?: typeof Boxes;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={24} strokeWidth={1.45} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="toggle-row">
      <span>
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={"switch " + (checked ? "on" : "")} aria-hidden="true" />
    </label>
  );
}
export function Busy({ label = "Saving…" }: { label?: string }) {
  return (
    <>
      <LoaderCircle className="spin" size={15} />
      {label}
    </>
  );
}
export function Status({
  children,
  tone = "purple",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={"status " + tone}>{children}</span>;
}
export function ProgressBar({
  value,
  color = "purple",
}: {
  value: number;
  color?: string;
}) {
  return (
    <span
      className={"progress-track " + color}
      role="progressbar"
      aria-label="Progress"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </span>
  );
}
export function CheckBox({
  checked,
  onClick,
  label,
}: {
  checked: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className={"task-check " + (checked ? "checked" : "")}
      onClick={onClick}
    >
      {checked && <Check size={12} />}
    </button>
  );
}
