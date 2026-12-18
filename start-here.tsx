"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Compass,
  Download,
  ShieldCheck,
  Waypoints,
} from "lucide-react";
import { useApp } from "./provider";
import { directory } from "./product-directory";
export function StartHere() {
  const { data } = useApp();
  const [selected, setSelected] = useState<
    "business" | "learning" | "personal"
  >("business");
  const product = directory.find((p) => p.id === selected)!;
  const copy = {
    business: {
      title: "Track your first product",
      text: "Add a catalog item with its real opening quantity and documented cost. Receive your next supplier delivery to establish a traceable stock record.",
      href: "/business/inventory",
      action: "Open inventory",
    },
    learning: {
      title: "Choose a practical project",
      text: "Read the published course brief, enroll when you’re ready, and complete your first exercise. Progress is saved only as you do the work.",
      href: "/learn/library",
      action: "Open the academy",
    },
    personal: {
      title: "Plan your next action",
      text: "Capture a task, give it a due date, and keep its supporting notes together. Your personal workspace starts empty and belongs to you.",
      href: "/tasks",
      action: "Open my tasks",
    },
  }[selected];
  return (
    <div className="launch-page start-here-page">
      <div className="launch-kicker">
        <i />
        PLATFORM / GETTING STARTED
      </div>
      <div className="launch-title">
        <div>
          <h1>Start here</h1>
          <p>A short guide to setting up your connected workspace.</p>
        </div>
        <span className="launch-pill">
          <Compass size={12} />
          Workspace guide
        </span>
      </div>
      <section className="start-hero">
        <div>
          <div className="eyebrow">
            <span className="signal-dot" /> ONE ACCOUNT. YOUR TOOLS.
          </div>
          <h2>
            Make Nexora <em>yours.</em>
          </h2>
          <p>
            Choose what you want to do first. You can explore the rest of the
            platform whenever you need it.
          </p>
        </div>
        <Waypoints size={80} strokeWidth={0.75} aria-hidden="true" />
      </section>
      <section className="start-choice">
        <div className="launch-section-heading">
          <b>01</b>
          <div>
            <h2>Choose your starting point</h2>
            <p>
              This selection changes the next step, not your account
              permissions.
            </p>
          </div>
        </div>
        <div className="start-product-options" aria-label="Starting workspace">
          {directory.map((p) => (
            <button
              type="button"
              key={p.id}
              className={p.id === selected ? "chosen" : ""}
              aria-pressed={p.id === selected}
              onClick={() => setSelected(p.id)}
            >
              <span className={"icon-tile " + p.tone}>
                <p.icon size={18} />
              </span>
              <strong>{p.name}</strong>
              <i>{p.id === selected && <Check size={10} />}</i>
            </button>
          ))}
        </div>
      </section>
      <section className="start-next panel">
        <div className="launch-section-heading">
          <b>02</b>
          <div>
            <h2>{copy.title}</h2>
            <p>{copy.text}</p>
          </div>
        </div>
        <div className="start-next-actions">
          <Link
            className="button primary"
            href={
              data
                ? copy.href
                : "/signup?product=" +
                  selected +
                  "&next=" +
                  encodeURIComponent(copy.href)
            }
          >
            {data ? copy.action : "Create my workspace"}
            <ArrowRight size={14} />
          </Link>
          {!data && (
            <Link
              className="button secondary"
              href={"/login?next=" + encodeURIComponent(copy.href)}
            >
              I have an account
            </Link>
          )}
          <Link
            href={selected === "learning" ? "/courses" : product.publicHref}
            className="text-link"
          >
            Preview product
            <ArrowUpRight size={12} />
          </Link>
        </div>
      </section>
      <div className="launch-columns">
        <Link className="panel launch-resource" href="/install">
          <span className="launch-square">
            <Download size={20} />
          </span>
          <div>
            <small>ON YOUR DEVICE</small>
            <h3>Install the app</h3>
            <p>Desktop and mobile installation instructions.</p>
          </div>
          <ChevronRight size={15} />
        </Link>
        <Link href="/privacy" className="panel launch-resource">
          <span className="launch-square">
            <ShieldCheck size={20} />
          </span>
          <div>
            <small>ACCOUNT CONTROLS</small>
            <h3>Private by default</h3>
            <p>Understand sessions, exports, and your data.</p>
          </div>
          <ChevronRight size={15} />
        </Link>
      </div>
    </div>
  );
}
