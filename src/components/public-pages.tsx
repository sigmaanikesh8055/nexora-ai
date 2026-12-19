"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  PackageCheck,
  ChevronRight,
  Receipt,
  ChartNoAxesCombined,
  GraduationCap,
  Orbit,
  Layers3,
  ShieldCheck,
  BookOpen,
  MessageSquare,
  LockKeyhole,
  CheckCircle2,
  Send,
} from "lucide-react";
import { api, useApp } from "./provider";
import { Busy, Status } from "./ui";
import { PlanCards } from "./settings";
import { Welcome, PublicLibrary } from "./welcome";
import { StartHere } from "./start-here";
import { InstallPage } from "./pwa";
import { PlatformShell } from "./platform-shell";
import type { PublicCourse } from "@/server/public-catalog";
import type { Plan } from "@/lib/types";
const products = [
  {
    id: "business-os",
    title: "Business OS",
    art: "business",
    color: "green",
    icon: BriefcaseBusiness,
    href: "/business",
    tag: "BUSINESS OPERATIONS / INDIA",
    headline: "A clearer view of your business.",
    description:
      "From supplier receipts to gross margins. Manage stock, sales, and customer relationships in one private, rupee-denominated workspace.",
    features: [
      [
        "Trace every unit",
        "Receive supplier deliveries, track FIFO cost layers, and reconcile stock counts. Every new stock change has a source and a recorded balance.",
      ],
      [
        "Keep the original sale",
        "Post retry-safe sales, print receipts, and record partial returns or cancellations without deleting the original invoice.",
      ],
      [
        "Understand your gross margin",
        "Compare net sales with their recorded cost, keep operating expenses separate, and inspect the source of each figure. Missing costs never become made-up profit.",
      ],
    ],
  },
  {
    id: "learning-academy",
    title: "Learning Academy",
    art: "academy",
    color: "purple",
    icon: GraduationCap,
    href: "/learn",
    tag: "PRACTICAL, PROJECT-BASED LEARNING",
    headline: "Build skills by building things.",
    description:
      "Move from a clear explanation to a practical exercise, a knowledge check, and a project you can show.",
    features: [
      [
        "Learn through small projects",
        "Study design, web development, AI automation, marketing, finance, and data analysis with a practical goal.",
      ],
      [
        "Make progress you can trace",
        "Save practical responses, pass lesson knowledge checks, and track your daily goal and learning streak.",
      ],
      [
        "From lessons to a portfolio",
        "Turn a course brief into a project with milestones. Submit your work and document what you learned.",
      ],
    ],
  },
  {
    id: "personal-assistant",
    title: "Personal AI",
    art: "personal",
    color: "blue",
    icon: Orbit,
    href: "/assistant",
    tag: "YOUR PERSONAL INTELLIGENCE",
    headline: "Intelligence with evidence.",
    description:
      "Ask about your workspace, inspect source calculations, and review proposed tasks and reports. Live answers require a configured provider.",
    features: [
      [
        "Answers tied to your records",
        "Choose a workspace and reporting window. Business figures come from your saved ledger and inventory, with a calculation receipt for each cited fact.",
      ],
      [
        "Review before anything is saved",
        "Request a task or report draft, inspect its destination and contents, and confirm it before a record is created. Financial and destructive actions are not available to the model.",
      ],
      [
        "Context you control",
        "Workspace sharing is off by default. Inspect the current scope and choose whether to share its records with the configured provider. You can still read saved chats when the provider is offline.",
      ],
    ],
  },
];
function Contact() {
  const { data } = useApp();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ref, setRef] = useState("");
  return (
    <section className="public-contact">
      <div>
        <div className="eyebrow">GET IN TOUCH</div>
        <h1>How can we help?</h1>
        <p>
          Have a workspace question, a product idea, or a plan request? Send a
          message to the Nexora support queue.
        </p>
        <div className="contact-note">
          <MessageSquare size={20} />
          <div>
            <strong>Workspace support</strong>
            <small>
              Your message is saved for review with a reference number. Keep the
              reference for your records.
            </small>
          </div>
        </div>
      </div>
      <div className="panel">
        {ref ? (
          <div className="contact-success">
            <CheckCircle2 size={32} className="text-green" />
            <h2>Request received</h2>
            <p>Your message is in the support queue.</p>
            <Status>Reference: {ref}</Status>
            <button className="button secondary" onClick={() => setRef("")}>
              Send another message
            </button>
          </div>
        ) : (
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setBusy(true);
              setErr("");
              try {
                const r = await api<{ reference: string }>("/api/portal", {
                  action: "contact",
                  email: f.get("email"),
                  subject: f.get("subject"),
                  body: f.get("body"),
                });
                setRef(r.reference);
              } catch (e) {
                setErr((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <h2>Send a message</h2>
            <label>
              Your email
              <input
                type="email"
                name="email"
                required
                defaultValue={data?.profile.email || ""}
                maxLength={254}
                placeholder="you@company.com"
              />
            </label>
            <label>
              Subject
              <input
                required
                name="subject"
                minLength={3}
                maxLength={140}
                defaultValue={params.get("subject") || ""}
                placeholder="How can we help?"
              />
            </label>
            <label>
              Message
              <textarea
                rows={5}
                name="body"
                required
                minLength={10}
                maxLength={6000}
                placeholder="Tell us a little more…"
              />
            </label>
            {err && <div className="form-error">{err}</div>}
            <button className="button primary" disabled={busy}>
              {busy ? (
                <Busy label="Sending…" />
              ) : (
                <>
                  <Send size={14} />
                  Send request
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
const policies: Record<string, [string, string][]> = {
  privacy: [
    [
      "Information in your workspace",
      "We store the account name and email you provide, a salted password hash, a hashed recovery code, and the records you choose to create. This includes business entries, projects, notes, tasks, messages, and lesson submissions. We do not store a readable password or recovery code.",
    ],
    [
      "Private by default",
      "Browsing the public pages does not create an account. Private workspace requests require a registered user’s authenticated session. New workspaces start empty. Session cookies are HTTP-only. In a secure embedded view, a separate partitioned cookie keeps the session scoped to its top-level site. A browser may still require a standalone tab. No authentication token is written to local storage.",
    ],
    [
      "AI processing",
      "Workspace reports are calculations from saved records, not AI responses. If no AI provider is configured, chat is unavailable and no prompt is sent. When live AI is configured and you send a message, your prompt, conversation context, and any attached text are sent to the configured provider. Saved workspace records and approved memory are included only when you enable workspace context.",
    ],
    [
      "Documents and community",
      "Supported text files are read when you attach them to a chat. Extracted passages may appear in the saved conversation. Learning-community posts are shared with other signed-in members only after you explicitly approve publication.",
    ],
    [
      "Installation and offline storage",
      "The optional PWA caches only an offline guide, its calculator assets, and app icons. Private pages, authentication responses, exports, conversations, documents, and financial records are never written to the service-worker cache. Offline calculator inputs remain in memory. Appearance settings may be stored on this device.",
    ],
    [
      "Your controls",
      "You can edit or delete records, conversations, and approved memory. Settings includes a JSON data export and permanent account deletion. Deleting an account removes its associated workspace records, submissions, and community posts from the application database.",
    ],
    [
      "Support",
      "Use the contact form for privacy questions. Messages submitted there are stored in the support queue. Include only information needed to resolve your request.",
    ],
  ],
  terms: [
    [
      "Using Nexora",
      "Nexora provides business recordkeeping, practical learning, and productivity tools. You are responsible for the accuracy of your entries, the content you upload, and the security of your account and recovery code.",
    ],
    [
      "AI and business outputs",
      "Review generated content before using it. AI results may contain errors. A ledger summary of collected revenue less recorded expenses is not a complete accounting statement, tax filing, or investment recommendation.",
    ],
    [
      "Learning records",
      "Lesson completions reflect submitted exercises and knowledge checks within Nexora. Project submissions and progress are not accredited credentials or independently verified qualifications.",
    ],
    [
      "Account records",
      "Only records entered or explicitly saved by the account holder appear in their workspace. Course examples are instructional content, not business transactions. Export important records regularly.",
    ],
    [
      "Plans and external actions",
      "The Free plan is available without a payment method. Paid checkout is not enabled. Local workflow runs require approval; unconfigured external connections cannot send messages or make purchases.",
    ],
    [
      "Acceptable use",
      "Use the service lawfully and respect other people’s privacy and intellectual property. Do not upload content without permission or attempt to access records belonging to another account. Contact support if you have a question about these terms.",
    ],
  ],
};
export function PublicPage({
  page,
  plans,
  catalog = [],
  courseId,
  aiConfigured = false,
}: {
  page: string;
  plans?: Plan[];
  catalog?: PublicCourse[];
  courseId?: string;
  aiConfigured?: boolean;
}) {
  const { data } = useApp();
  const product = products.find((p) => p.id === page);
  return (
    <PlatformShell page={page} catalog={catalog} courseId={courseId}>
      {page === "start" ? (
        <StartHere />
      ) : page === "install" ? (
        <InstallPage />
      ) : page === "home" ? (
        <Welcome catalog={catalog} />
      ) : page === "courses" ? (
        <PublicLibrary catalog={catalog} courseId={courseId} />
      ) : product ? (
        <>
          <section
            className={
              "marketing-product-hero " +
              product.color +
              (product.id === "business-os" ? " public-business-hero" : "")
            }
          >
            <Image
              width={product.id === "business-os" ? 1500 : 480}
              height={product.id === "business-os" ? 497 : 480}
              sizes={
                product.id === "business-os"
                  ? "(max-width:760px) 300px, 700px"
                  : "(max-width:760px) 150px, 310px"
              }
              src={
                product.id === "business-os"
                  ? "/images/business-ledger.webp"
                  : "/images/" + product.art + ".webp"
              }
              alt={product.title + " illustration"}
            />
            <div className="eyebrow">{product.tag}</div>
            <span className="product-name">NEXORA / {product.title}</span>
            <h1>{product.headline}</h1>
            <p>{product.description}</p>
            {product.id === "personal-assistant" && (
              <div className="provider-availability">
                <span className="tiny-dot" />
                {aiConfigured
                  ? "AI provider configured"
                  : "Live AI is not configured · Workspace tools available"}
              </div>
            )}
            <Link
              href={
                data
                  ? product.href
                  : product.id === "learning-academy"
                    ? "/courses"
                    : "/login?next=" + encodeURIComponent(product.href)
              }
              className="button primary"
            >
              {data
                ? "Open " + product.title
                : product.id === "learning-academy"
                  ? "Browse published courses"
                  : "Sign in to workspace"}
              <ArrowRight size={15} />
            </Link>
          </section>
          {product.id === "business-os" && (
            <div className="business-process-strip">
              <span>
                <PackageCheck size={17} />
                <b>01</b>Receive stock
              </span>
              <ChevronRight size={13} />
              <span>
                <Receipt size={17} />
                <b>02</b>Record a sale
              </span>
              <ChevronRight size={13} />
              <span>
                <ChartNoAxesCombined size={17} />
                <b>03</b>Review margins
              </span>
            </div>
          )}
          <div className="public-feature-grid">
            {product.features.map(([title, desc], i) => (
              <article className="panel" key={title}>
                <span className="feature-number">0{i + 1}</span>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </>
      ) : page === "pricing" ? (
        <>
          <div className="public-page-title">
            <div className="eyebrow">WORKSPACE PLANS</div>
            <h1>Start simple. Grow with Nexora.</h1>
            <p>
              The currently available account plan. No checkout or payment
              method is required.
            </p>
          </div>
          <PlanCards
            plans={plans || []}
            current={data?.profile.plan}
            publicPage
          />
          <div className="inline-notice">
            <LockKeyhole size={16} />
            <p>
              Paid subscriptions are not available. No charges or payment
              authorizations are made.
            </p>
          </div>
        </>
      ) : page === "contact" ? (
        <Contact />
      ) : page === "privacy" || page === "terms" ? (
        <article className="policy-page">
          <div className="eyebrow">NEXORA / LEGAL</div>
          <h1>
            {page === "privacy" ? "Privacy Policy" : "Terms and Conditions"}
          </h1>
          <p className="policy-lead">
            {page === "privacy"
              ? "A clear explanation of how this workspace handles your information."
              : "The terms that apply when you use the Nexora workspace."}
          </p>
          {policies[page].map(([title, body], i) => (
            <section key={title}>
              <h2>
                {i + 1}. {title}
              </h2>
              <p>{body}</p>
            </section>
          ))}
          <Link href="/contact" className="button secondary">
            Contact support
            <ArrowUpRight size={14} />
          </Link>
        </article>
      ) : page === "about" ? (
        <>
          <div className="public-page-title">
            <div className="eyebrow">ABOUT NEXORA</div>
            <h1>Intelligence with a practical purpose.</h1>
            <p>
              Help people learn valuable skills, run healthier businesses, and
              take back time for the work that matters.
            </p>
          </div>
          <div className="about-landscape" />
          <div className="public-feature-grid">
            {[
              [
                Layers3,
                "Connected by design",
                "A lesson can become a project. A project can become a portfolio. Business records can become a useful conversation, all within one account.",
              ],
              [
                ShieldCheck,
                "Trust comes first",
                "Account-owned records, opt-in memory, and explicit confirmation for workspace workflow actions. You stay in control of your workspace.",
              ],
              [
                BookOpen,
                "Built for real work",
                "India-first currency and business workflows meet practical, English-language lessons for learners and teams everywhere.",
              ],
            ].map(([Icon, title, desc]) => {
              const I = Icon as typeof Layers3;
              return (
                <article className="panel" key={String(title)}>
                  <I size={22} className="text-purple" />
                  <h3>{String(title)}</h3>
                  <p>{String(desc)}</p>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="public-page-title">
            <div className="eyebrow">PLATFORM FEATURES</div>
            <h1>Your work, more connected.</h1>
            <p>
              Practical tools, shared context, and a single place to make
              progress.
            </p>
          </div>
          <div className="public-feature-grid">
            {products.flatMap((p) =>
              p.features.map(([name, description]) => (
                <article key={name} className="panel">
                  <span className={"icon-tile " + p.color}>
                    <p.icon size={18} />
                  </span>
                  <small className="feature-product">{p.title}</small>
                  <h3>{name}</h3>
                  <p>{description}</p>
                  <Link className="text-link" href={"/" + p.id}>
                    Explore product
                    <ArrowUpRight size={12} />
                  </Link>
                </article>
              )),
            )}
          </div>
        </>
      )}
    </PlatformShell>
  );
}
