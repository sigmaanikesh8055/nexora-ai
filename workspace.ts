import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, desc, asc, gte, lt, count, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { catalog } from "@/lib/catalog";
import {
  defaults,
  defaultPlans,
  kinds,
  type Workspace,
  type Entry,
  type Course,
  type Lesson,
} from "@/lib/types";
import { AppError, storeSession, type SessionGrant } from "./security";
import { asCredit } from "./business/queries";
import { providerStatus } from "./ai/providers";
let boot: Promise<void> | undefined;
export function ensureCatalog() {
  if (!boot)
    boot = (async () => {
      await db.transaction(async (tx) => {
        await tx.delete(s.sessions).where(lt(s.sessions.expiresAt, new Date()));
        await tx
          .delete(s.rateLimits)
          .where(lt(s.rateLimits.expiresAt, new Date()));
        await tx
          .delete(s.users)
          .where(
            and(
              eq(s.users.demo, true),
              lt(s.users.createdAt, new Date(Date.now() - 7 * 86400000)),
            ),
          );
        await tx.insert(s.plans).values(defaultPlans).onConflictDoNothing();
        for (const c of catalog) {
          const { lessons, ...record } = c;
          await tx.insert(s.courses).values(record).onConflictDoNothing();
          await tx
            .insert(s.lessons)
            .values(
              lessons.map((content, position) => ({
                id: content.id,
                courseId: c.id,
                position,
                content,
              })),
            )
            .onConflictDoNothing();
        }
      });
    })().catch((e) => {
      boot = undefined;
      throw e;
    });
  return boot;
}
export async function createAccount(
  name: string,
  email: string,
  passwordHash: string,
  recoveryHash: string,
  enabledProducts: string[],
  grant: SessionGrant,
) {
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(s.plans).values(defaultPlans).onConflictDoNothing();
    const records = await tx
      .insert(s.users)
      .values({ id, email, passwordHash, recoveryHash })
      .onConflictDoNothing()
      .returning({ id: s.users.id });
    if (!records.length)
      throw new AppError(
        "An account with this email already exists. Try signing in.",
        409,
      );
    await tx.insert(s.profiles).values({
      userId: id,
      name,
      profession: "",
      organization: "Personal workspace",
      prefs: {
        ...defaults,
        business: enabledProducts.includes("business"),
        learning: enabledProducts.includes("learning"),
        personal: enabledProducts.includes("personal"),
      },
    });
    await tx.insert(s.subscriptions).values({ userId: id, planId: "free" });
    await storeSession(tx, id, grant);
  });
  return id;
}
export async function getWorkspace(userId: string): Promise<Workspace> {
  await ensureCatalog();
  const [account] = await db
    .select({
      id: s.users.id,
      email: s.users.email,
      role: s.users.role,
      name: s.profiles.name,
      profession: s.profiles.profession,
      organization: s.profiles.organization,
      prefs: s.profiles.prefs,
      plan: s.subscriptions.planId,
    })
    .from(s.users)
    .innerJoin(s.profiles, eq(s.profiles.userId, s.users.id))
    .innerJoin(s.subscriptions, eq(s.subscriptions.userId, s.users.id))
    .where(and(eq(s.users.id, userId), eq(s.users.demo, false)))
    .limit(1);
  if (!account) throw new AppError("Account not found.", 401);
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  const [
    groups,
    credits,
    snapshots,
    courses,
    lessons,
    enrolled,
    completed,
    threads,
    plans,
    [usage],
  ] = await Promise.all([
    Promise.all(
      kinds.map(async (kind) => {
        const table = s.tables[kind];
        const rows = await db
          .select()
          .from(table)
          .where(eq(table.userId, userId))
          .orderBy(desc(table.date), asc(table.createdAt));
        return rows.map(
          ({ userId: _user, createdAt: _created, ...row }): Entry => ({
            ...row,
            kind,
          }),
        );
      }),
    ),
    db
      .select()
      .from(s.saleCredits)
      .where(eq(s.saleCredits.userId, userId))
      .orderBy(desc(s.saleCredits.createdAt)),
    db.select().from(s.saleCosts).where(eq(s.saleCosts.userId, userId)),
    db.select().from(s.courses).where(eq(s.courses.published, true)),
    db
      .select({
        courseId: s.lessons.courseId,
        content: sql<Lesson>`case when exists (select 1 from ${s.completions} where ${s.completions.userId}=${userId} and ${s.completions.lessonId}=${s.lessons.id}) then ${s.lessons.content} else ${s.lessons.content} - 'answer' end`,
      })
      .from(s.lessons)
      .innerJoin(s.courses, eq(s.courses.id, s.lessons.courseId))
      .where(eq(s.courses.published, true))
      .orderBy(asc(s.lessons.position)),
    db.select().from(s.enrollments).where(eq(s.enrollments.userId, userId)),
    db
      .select()
      .from(s.completions)
      .where(eq(s.completions.userId, userId))
      .orderBy(asc(s.completions.createdAt)),
    db
      .select()
      .from(s.conversations)
      .where(eq(s.conversations.userId, userId))
      .orderBy(desc(s.conversations.createdAt)),
    db.select().from(s.plans).where(eq(s.plans.id, account.plan)),
    db
      .select({ n: count() })
      .from(s.usage)
      .where(
        and(
          eq(s.usage.userId, userId),
          eq(s.usage.mode, "live"),
          gte(s.usage.createdAt, month),
        ),
      ),
  ]);
  const costsBySale = new Map(snapshots.map((v) => [v.saleId, v]));
  return {
    reversals: credits.map(asCredit),
    profile: {
      ...account,
      prefs: { ...defaults, ...account.prefs },
    },
    entries: groups
      .flat()
      .filter(
        (e) =>
          !(
            ["product", "customer", "expense"].includes(e.kind) &&
            e.status === "Archived"
          ),
      )
      .map((e) => {
        if (e.kind !== "sale") return e;
        const basis = costsBySale.get(e.id);
        return {
          ...e,
          meta: {
            ...e.meta,
            knownCostMinor: basis?.knownCost ?? 0,
            unknownCostUnits: basis?.unknownUnits ?? e.quantity,
            productId: basis?.productId ?? String(e.meta.productId || ""),
            customerId: basis?.customerId ?? String(e.meta.customerId || ""),
          },
        };
      }),
    courses: courses.map((c): Course => ({
      ...c,
      lessons: lessons.filter((l) => l.courseId === c.id).map((l) => l.content),
    })),
    enrollments: enrolled.map((e) => ({
      courseId: e.courseId,
      completed: completed
        .filter((c) => c.courseId === e.courseId)
        .map((c) => c.lessonId),
      activity: completed
        .filter((c) => c.courseId === e.courseId)
        .map((c) => c.createdAt.toISOString()),
    })),
    conversations: threads.map(({ userId: _id, ...c }) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
    })),
    plans,
    usage: usage.n,
    liveAI: providerStatus().configured,
  };
}
