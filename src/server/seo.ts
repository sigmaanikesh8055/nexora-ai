import "server-only";
import type { Metadata } from "next";
import { publishedCatalog } from "./public-catalog";
import { siteOrigin, searchableDeployment } from "./site";
export const publicRoutes: Record<
  string,
  { title: string; description: string }
> = {
  home: {
    title: "Nexora AI — Business, Learning & Personal Workspace",
    description:
      "Manage an India-first business ledger, learn through practical projects, and organize tasks and research in one private Nexora workspace.",
  },
  start: {
    title: "Start here",
    description:
      "Choose a starting workspace, create a private account, and complete your first practical task in Nexora.",
  },
  install: {
    title: "Install Nexora",
    description:
      "Install Nexora on a compatible phone or desktop. Learn what is available offline and how private account data is protected.",
  },
  features: {
    title: "Platform features",
    description:
      "Explore Nexora’s connected inventory, sales, learning, research, productivity, and source-linked intelligence tools.",
  },
  "business-os": {
    title: "Business OS for Indian small businesses",
    description:
      "Track inventory receipts, FIFO costs, sales credits and gross margins in INR. Review customer history and trace stock movements using your own records.",
  },
  "learning-academy": {
    title: "Practical Learning Academy",
    description:
      "Learn through focused explanations, hands-on exercises and project briefs. Track your submitted work and knowledge checks in your own account.",
  },
  "personal-assistant": {
    title: "Nexora Intelligence & personal productivity",
    description:
      "Organize tasks, notes and research. Inspect workspace evidence and review proposed actions with an optional server-configured AI provider.",
  },
  courses: {
    title: "Project-based course library",
    description:
      "Browse Nexora’s published practical courses in business, technology, design and more. Read course and project details before enrolling.",
  },
  pricing: {
    title: "Workspace pricing",
    description:
      "Review the available free Nexora workspace plan. No card details or paid checkout are required.",
  },
  about: {
    title: "About Nexora",
    description:
      "Learn how Nexora connects business recordkeeping, project-based learning and personal productivity.",
  },
  contact: {
    title: "Contact Nexora support",
    description:
      "Submit a workspace question or product issue to the Nexora support queue.",
  },
  privacy: {
    title: "Privacy policy",
    description:
      "Understand how Nexora handles account information, workspace records, optional AI processing, exports and deletion.",
  },
  terms: {
    title: "Terms and conditions",
    description:
      "Read the terms for Nexora accounts, workspace tools, practical learning records, and optional AI features.",
  },
};
export async function pageMetadata(
  slug: string[],
  privateTitle = "Workspace",
): Promise<Metadata> {
  const [section, id] = slug;
  let item = publicRoutes[section];
  if (!item || slug.length > 2 || (id && section !== "courses"))
    return {
      title: privateTitle,
      robots: { index: false, follow: false },
      description: "Private Nexora workspace access.",
    };
  if (section === "courses" && id) {
    const c = (await publishedCatalog()).find((c) => c.id === id);
    if (!c)
      return {
        title: "Course unavailable",
        robots: { index: false, follow: false },
      };
    item = {
      title: c.title + " — course & project brief",
      description: c.description,
    };
  }
  const canonical = siteOrigin() + "/" + slug.map(encodeURIComponent).join("/");
  const title = item.title;
  return {
    title: section === "home" ? { absolute: title } : title,
    description: item.description,
    alternates: { canonical },
    robots: { index: searchableDeployment(), follow: searchableDeployment() },
    openGraph: {
      type: "website",
      siteName: "Nexora AI",
      locale: "en_IN",
      url: canonical,
      title,
      description: item.description,
      images: [
        {
          url: siteOrigin() + "/social-cover.png",
          width: 1200,
          height: 630,
          alt: "Nexora: your connected business, learning, and personal workspace",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: item.description,
      images: [siteOrigin() + "/social-cover.png"],
    },
  };
}
export function serializeJsonLd({ value }: { value: unknown }) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}
