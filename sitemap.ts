import type { MetadataRoute } from "next";
import { publicRoutes } from "@/server/seo";
import { siteOrigin } from "@/server/site";
import { publishedCatalog } from "@/server/public-catalog";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteOrigin();
  const catalog = await publishedCatalog();
  return [
    ...Object.keys(publicRoutes).map((p) => ({ url: `${base}/${p}` })),
    ...catalog.map((c) => ({
      url: base + "/courses/" + encodeURIComponent(c.id),
    })),
  ];
}
