import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { WorkspaceProvider } from "@/components/provider";
import { AppChrome } from "@/components/shell";
import { currentUser } from "@/server/security";
import { getWorkspace } from "@/server/workspace";
import "./globals.css";
import "./workspaces.css";
import "./platform.css";
import "./interface.css";
import "./intelligence.css";
import "./business.css";
import "./launch.css";
import { PwaRuntime } from "@/components/pwa";
import { siteOrigin } from "@/server/site";
export const dynamic = "force-dynamic";
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#101417" },
    { media: "(prefers-color-scheme: light)", color: "#f5f7f6" },
  ],
};
export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(siteOrigin()),
    applicationName: "Nexora",
    title: {
      default: "Nexora AI — Connected Workspace",
      template: "%s · Nexora AI",
    },
    description:
      "One private workspace for business operations, project-based learning, and personal productivity.",
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/icons/nexora-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [
        {
          url: "/icons/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
    appleWebApp: { capable: true, title: "Nexora", statusBarStyle: "default" },
    verification: {
      google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
      other: process.env.BING_SITE_VERIFICATION
        ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION }
        : {},
    },
    robots: { index: false, follow: false },
    formatDetection: { telephone: false },
  };
}
export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await currentUser();
  const initial = user ? await getWorkspace(user.id) : null;
  return (
    <html lang="en" data-theme={initial?.profile.prefs.theme || "dark"}>
      <body>
        <WorkspaceProvider initial={initial}>
          <PwaRuntime />
          <AppChrome>{children}</AppChrome>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
