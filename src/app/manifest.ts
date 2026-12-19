import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Nexora — Connected Workspace",
    short_name: "Nexora",
    description:
      "A private workspace for business operations, practical learning, and personal productivity.",
    lang: "en-IN",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0b0e10",
    theme_color: "#101417",
    categories: ["business", "productivity", "education"],
    prefer_related_applications: false,
    icons: [
      {
        src: "/icons/nexora-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/nexora-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/nexora-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "My workspace", url: "/dashboard" },
      { name: "Course library", url: "/courses" },
      { name: "Getting started", url: "/start" },
    ],
  };
}
