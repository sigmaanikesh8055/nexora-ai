import { Suspense } from "react";
import { pageMetadata, serializeJsonLd } from "@/server/seo";
import { siteOrigin } from "@/server/site";
export async function generateMetadata() {
  return (await currentUser())
    ? pageMetadata(["dashboard"], "My dashboard")
    : pageMetadata(["home"]);
}
import { currentUser } from "@/server/security";
import { publishedCatalog } from "@/server/public-catalog";
import { PublicPage } from "@/components/public-pages";
import Dashboard from "@/components/dashboard";
export default async function Home() {
  const user = await currentUser();
  if (user) return <Dashboard />;
  return (
    <Suspense>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd({
            value: {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Nexora AI",
              url: siteOrigin() + "/home",
              inLanguage: "en-IN",
              description:
                "Business operations, practical learning, and personal productivity.",
            },
          }),
        }}
      />
      <PublicPage page="home" catalog={await publishedCatalog()} />
    </Suspense>
  );
}
