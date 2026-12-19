"use client";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  ChartNoAxesColumnIncreasing,
  GraduationCap,
  Orbit,
} from "lucide-react";
import type { Preferences } from "@/lib/types";
export const directory = [
  {
    id: "business" as const,
    name: "Business OS",
    eyebrow: "BUSINESS OPERATIONS",
    tone: "green",
    icon: ChartNoAxesColumnIncreasing,
    art: "business",
    description:
      "Track stock, suppliers, sales, and gross margins in one place.",
    publicHref: "/business-os",
    href: "/business",
    cta: "Explore Business OS",
  },
  {
    id: "learning" as const,
    name: "Learning Academy",
    eyebrow: "PRACTICAL LEARNING",
    tone: "purple",
    icon: GraduationCap,
    art: "academy",
    description:
      "Build practical skills with guided lessons and hands-on projects.",
    publicHref: "/learning-academy",
    href: "/learn",
    cta: "Explore the academy",
  },
  {
    id: "personal" as const,
    name: "Personal AI",
    eyebrow: "PERSONAL PRODUCTIVITY",
    tone: "blue",
    icon: Orbit,
    art: "personal",
    description:
      "Bring your tasks, notes, and research into one focused workspace.",
    publicHref: "/personal-assistant",
    href: "/personal",
    cta: "Explore Personal AI",
  },
];
export function ProductDirectory({
  member = false,
  prefs,
}: {
  member?: boolean;
  prefs?: Preferences;
}) {
  const items = directory.filter((p) => !member || !prefs || prefs[p.id]);
  return (
    <div className="directory-grid">
      {items.map((p) => (
        <Link
          key={p.id}
          href={member ? p.href : p.publicHref}
          className={`directory-card landing-product ${p.tone}`}
        >
          <div className="directory-card-grid" aria-hidden="true" />
          <div className="directory-art">
            <Image
              width={240}
              height={240}
              sizes="(max-width: 760px) 140px, 190px"
              src={"/images/" + p.art + ".webp"}
              alt=""
            />
          </div>
          <div className="directory-card-label">
            <span className="directory-symbol">
              <p.icon size={16} strokeWidth={1.7} />
            </span>
            <span>{p.eyebrow}</span>
          </div>
          <h3>{p.name}</h3>
          <p>{p.description}</p>
          <div className="directory-card-footer">
            <span>{member ? "Open workspace" : p.cta}</span>
            <ArrowUpRight size={14} />
          </div>
        </Link>
      ))}
    </div>
  );
}
