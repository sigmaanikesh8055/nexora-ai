import type { Metadata } from "next";
import { pageMetadata } from "@/server/seo";
import { safeDestination } from "@/lib/auth-navigation";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { eq } from "drizzle-orm";
import { publishedCatalog } from "@/server/public-catalog";
import { currentUser } from "@/server/security";
import { ensureCatalog } from "@/server/workspace";
import Dashboard from "@/components/dashboard";
import { Business } from "@/components/business";
import { businessTabs } from "@/lib/business";
import { Academy, CoursePage } from "@/components/academy";
import { Assistant } from "@/components/assistant";
import { providerStatus } from "@/server/ai/providers";
import { WorkspaceReports } from "@/components/reports";
import {
  Personal,
  TasksNotes,
  Projects,
  Automations,
} from "@/components/productivity";
import { Settings, ProfilePage, Billing } from "@/components/settings";
import { AuthPage } from "@/components/auth";
import { PublicPage } from "@/components/public-pages";
import { AdminPanel } from "@/components/admin";
type Props = {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const titles: Record<string, string> = {
  home: "Connected AI Workspace",
  start: "Start here",
  install: "Install Nexora",
  dashboard: "Command Center",
  assistant: "AI Assistant",
  reports: "Workspace Reports",
  business: "Business Workspace",
  learn: "Learning Academy",
  personal: "Personal AI",
  projects: "My Projects",
  tasks: "Tasks & Notes",
  notes: "My Notes",
  settings: "Workspace Settings",
  profile: "My Profile",
  billing: "Subscription & Billing",
  automations: "Automations",
  admin: "Administration",
  login: "Sign In",
  signup: "Create an Account",
  reset: "Recover Your Account",
  pricing: "Pricing",
  courses: "Course Library",
  features: "Features",
  about: "About Nexora",
  contact: "Contact",
  privacy: "Privacy Policy",
  terms: "Terms and Conditions",
  "business-os": "Business OS",
  "learning-academy": "Practical Learning Academy",
  "personal-assistant": "Personal Assistant",
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return pageMetadata(slug, titles[slug[0]] || "Page unavailable");
}
export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params;
  const [a, b, c] = slug;
  if (c || !Object.hasOwn(titles, a)) notFound();
  if (a === "courses" && !b)
    return <PublicPage page="courses" catalog={await publishedCatalog()} />;
  if (
    [
      "home",
      "start",
      "install",
      "features",
      "about",
      "contact",
      "pricing",
      "privacy",
      "terms",
      "business-os",
      "learning-academy",
      "personal-assistant",
    ].includes(a) &&
    !b
  ) {
    let list;
    if (a === "pricing") {
      await ensureCatalog();
      list = await db.select().from(plans).where(eq(plans.id, "free"));
    }
    return (
      <Suspense>
        <PublicPage
          page={a}
          plans={list}
          catalog={a === "home" ? await publishedCatalog() : []}
          aiConfigured={providerStatus().configured}
        />
      </Suspense>
    );
  }
  if ((a === "login" || a === "signup" || a === "reset") && !b)
    return (
      <Suspense>
        <AuthPage key={a} mode={a} />
      </Suspense>
    );
  const user = await currentUser();
  if (!user) {
    const q = await searchParams;
    const lens = new URLSearchParams();
    for (const k of ["scope", "view", "tool", "period", "project", "lesson"])
      if (typeof q[k] === "string") lens.set(k, q[k] as string);
    const dest = safeDestination(
      "/" + slug.join("/") + (lens.size ? "?" + lens.toString() : ""),
    );
    redirect("/login?next=" + encodeURIComponent(dest));
  }
  if (a === "admin" && !b) {
    if (user.role !== "admin") notFound();
    return <AdminPanel />;
  }
  if (a === "dashboard" && !b) return <Dashboard />;
  if (a === "business" && (!b || businessTabs.some((t) => t === b)))
    return <Business tab={b || "overview"} />;
  if (a === "learn") {
    if (!b || b === "library" || b === "community")
      return <Academy key={b || "learning"} tab={b || "my-learning"} />;
    return <CoursePage key={b} id={b} />;
  }
  if (a === "reports" && !b)
    return (
      <Suspense>
        <WorkspaceReports />
      </Suspense>
    );
  if (a === "assistant" && !b)
    return (
      <Suspense>
        <Assistant />
      </Suspense>
    );
  if (a === "personal" && !b) return <Personal />;
  if ((a === "tasks" || a === "notes") && !b)
    return <TasksNotes key={a} tab={a} />;
  if (a === "projects") return <Projects key={b || "projects"} id={b} />;
  if (a === "settings" && !b) return <Settings />;
  if (a === "profile" && !b) return <ProfilePage />;
  if (a === "billing" && !b) return <Billing />;
  if (a === "automations" && !b) return <Automations />;
  notFound();
}
