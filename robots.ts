import type { MetadataRoute } from "next";
import { siteOrigin, searchableDeployment } from "@/server/site";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: searchableDeployment()
      ? {
          userAgent: "*",
          allow: "/",
          disallow: [
            "/api/",
            "/dashboard",
            "/business$",
            "/business/",
            "/learn$",
            "/learn/",
            "/personal$",
            "/assistant",
            "/reports",
            "/tasks",
            "/notes",
            "/projects",
            "/automations",
            "/billing",
            "/profile",
            "/settings",
            "/admin",
            "/offline.html",
            "/sw.js",
          ],
        }
      : { userAgent: "*", disallow: "/" },
    sitemap: siteOrigin() + "/sitemap.xml",
  };
}
