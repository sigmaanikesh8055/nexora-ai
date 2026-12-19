import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publishedCatalog } from "@/server/public-catalog";
import { pageMetadata, serializeJsonLd } from "@/server/seo";
import { siteOrigin } from "@/server/site";
import { PublicPage } from "@/components/public-pages";
type Props = { params: Promise<{ courseId: string }> };
// A public course must be resolved before flushing any loading boundary. Otherwise
// an unpublished course may become a streamed soft-404 with a successful HTTP status.
export const dynamic = "force-dynamic";
async function courseOr404(id: string) {
  const catalog = await publishedCatalog();
  const course = catalog.find((v) => v.id === id);
  if (!course) notFound();
  return { catalog, course };
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  await courseOr404(courseId);
  return pageMetadata(["courses", courseId]);
}
export default async function PublicCoursePage({ params }: Props) {
  const { courseId } = await params;
  const { catalog, course } = await courseOr404(courseId);
  const base = siteOrigin();
  const descriptor = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.description,
    url: base + "/courses/" + encodeURIComponent(course.id),
    inLanguage: "en",
    provider: {
      "@type": "Organization",
      name: "Nexora AI",
      url: base + "/home",
    },
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd({ value: descriptor }),
        }}
      />
      <PublicPage page="courses" catalog={catalog} courseId={courseId} />
    </>
  );
}
