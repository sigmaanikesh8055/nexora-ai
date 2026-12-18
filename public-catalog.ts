import "server-only";
import { cache } from "react";
import { asc, eq, count, sql } from "drizzle-orm";
import { db } from "@/db";
import { courses, lessons } from "@/db/schema";
import { ensureCatalog } from "./workspace";
export type PublicCourse = {
  id: string;
  title: string;
  category: string;
  description: string;
  project: string;
  color: string;
  icon: string;
  lessonCount: number;
  minutes: number;
};
// This public query contains catalog data only: no profiles, enrollments, or member records.
export const publishedCatalog = cache(async (): Promise<PublicCourse[]> => {
  await ensureCatalog();
  return db
    .select({
      id: courses.id,
      title: courses.title,
      category: courses.category,
      description: courses.description,
      project: courses.project,
      color: courses.color,
      icon: courses.icon,
      lessonCount: count(lessons.id),
      minutes: sql<number>`coalesce(sum((${lessons.content}->>'minutes')::integer),0)::integer`,
    })
    .from(courses)
    .leftJoin(lessons, eq(lessons.courseId, courses.id))
    .where(eq(courses.published, true))
    .groupBy(courses.id)
    .orderBy(asc(courses.title));
});
