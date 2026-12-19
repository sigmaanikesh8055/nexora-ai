import { randomUUID } from "node:crypto";
import { z } from "zod";
import { and, eq, desc, count, sum, sql, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import {
  requireUser,
  currentUser,
  fail,
  readBody,
  limit,
  address,
  AppError,
} from "@/server/security";
import { getWorkspace, ensureCatalog } from "@/server/workspace";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    const u = await requireUser();
    if (q.get("view") === "export") {
      const [
        workspace,
        messages,
        assessments,
        requests,
        discussions,
        usage,
        inventoryMovements,
        intelligenceDetails,
      ] = await Promise.all([
        getWorkspace(u.id),
        db.select().from(s.messages).where(eq(s.messages.userId, u.id)),
        db.select().from(s.completions).where(eq(s.completions.userId, u.id)),
        db.select().from(s.support).where(eq(s.support.userId, u.id)),
        db.select().from(s.discussions).where(eq(s.discussions.userId, u.id)),
        db.select().from(s.usage).where(eq(s.usage.userId, u.id)),
        db.select().from(s.inventoryLog).where(eq(s.inventoryLog.userId, u.id)),
        db
          .select({
            messageId: s.intelligenceResponses.messageId,
            provider: s.intelligenceResponses.provider,
            model: s.intelligenceResponses.model,
            snapshot: s.intelligenceResponses.snapshot,
            blocks: s.intelligenceResponses.blocks,
            draft: s.intelligenceResponses.draft,
            approval: s.intelligenceResponses.approval,
            resultId: s.intelligenceResponses.resultId,
            createdAt: s.intelligenceResponses.createdAt,
          })
          .from(s.intelligenceResponses)
          .where(eq(s.intelligenceResponses.userId, u.id)),
      ]);
      return Response.json(
        {
          exportedAt: new Date().toISOString(),
          workspace,
          messages,
          assessments,
          requests,
          discussions,
          usage,
          inventoryMovements,
          intelligenceDetails,
          businessLedger: await db.transaction(
            async (tx) => ({
              suppliers: await tx
                .select()
                .from(s.suppliers)
                .where(eq(s.suppliers.userId, u.id)),
              purchases: await tx
                .select()
                .from(s.purchases)
                .where(eq(s.purchases.userId, u.id)),
              returns: await tx
                .select()
                .from(s.saleCredits)
                .where(eq(s.saleCredits.userId, u.id)),
              costLots: await tx
                .select()
                .from(s.costLots)
                .where(eq(s.costLots.userId, u.id)),
              costSnapshots: await tx
                .select()
                .from(s.saleCosts)
                .where(eq(s.saleCosts.userId, u.id)),
              fifoAllocations: await tx
                .select()
                .from(s.allocations)
                .where(eq(s.allocations.userId, u.id)),
              audit: await tx
                .select({
                  id: s.businessCommands.id,
                  event: s.businessCommands.event,
                  entity: s.businessCommands.entity,
                  entityId: s.businessCommands.entityId,
                  date: s.businessCommands.date,
                  details: s.businessCommands.details,
                  createdAt: s.businessCommands.createdAt,
                })
                .from(s.businessCommands)
                .where(eq(s.businessCommands.userId, u.id)),
              archivedProducts: await tx
                .select()
                .from(s.products)
                .where(
                  and(
                    eq(s.products.userId, u.id),
                    eq(s.products.status, "Archived"),
                  ),
                ),
              archivedExpenses: await tx
                .select()
                .from(s.expenses)
                .where(
                  and(
                    eq(s.expenses.userId, u.id),
                    eq(s.expenses.status, "Archived"),
                  ),
                ),
              archivedCustomers: await tx
                .select()
                .from(s.customers)
                .where(
                  and(
                    eq(s.customers.userId, u.id),
                    eq(s.customers.status, "Archived"),
                  ),
                ),
            }),
            { isolationLevel: "repeatable read", accessMode: "read only" },
          ),
        },
        {
          headers: {
            "Content-Disposition":
              'attachment; filename="nexora-workspace.json"',
            "Cache-Control": "no-store",
          },
        },
      );
    }
    if (q.get("view") === "community") {
      const rows = await db
        .select({
          id: s.discussions.id,
          author: s.discussions.author,
          body: s.discussions.body,
          createdAt: s.discussions.createdAt,
          owner: s.discussions.userId,
        })
        .from(s.discussions)
        .where(eq(s.discussions.courseId, q.get("course") || "general"))
        .orderBy(desc(s.discussions.createdAt))
        .limit(60);
      return Response.json({
        posts: rows.map(({ owner, ...r }) => ({ ...r, mine: owner === u.id })),
      });
    }
    if (q.get("view") === "admin") {
      if (u.role !== "admin")
        throw new AppError("Administrator access is required.", 403);
      const [users, support, usage, courseList, plans, subs] =
        await Promise.all([
          db
            .select({
              id: s.users.id,
              email: s.users.email,
              role: s.users.role,
              createdAt: s.users.createdAt,
            })
            .from(s.users)
            .where(eq(s.users.demo, false))
            .orderBy(desc(s.users.createdAt))
            .limit(200),
          db
            .select()
            .from(s.support)
            .orderBy(desc(s.support.createdAt))
            .limit(100),
          db
            .select({
              mode: s.usage.mode,
              state: s.usage.requestState,
              requests: count(),
              input: sum(s.usage.inputTokens),
              unreported: sql<number>`count(*) filter(where ${s.usage.metering} <> 'reported')::int`,
              output: sum(s.usage.outputTokens),
            })
            .from(s.usage)
            .where(inArray(s.usage.mode, ["live", "failed"]))
            .groupBy(s.usage.mode, s.usage.requestState),
          db.select().from(s.courses),
          db.select().from(s.plans).where(eq(s.plans.id, "free")),
          db
            .select({ plan: s.subscriptions.planId, count: count() })
            .from(s.subscriptions)
            .innerJoin(s.users, eq(s.users.id, s.subscriptions.userId))
            .where(eq(s.users.demo, false))
            .groupBy(s.subscriptions.planId),
        ]);
      return Response.json({
        users,
        support,
        usage,
        courses: courseList,
        plans,
        subscriptions: subs,
        health: "Connected",
      });
    }
    throw new AppError("Unknown view.", 404);
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    const b = await readBody(req, 16000);
    if (b.action === "contact") {
      await limit(`support:${address(req)}`, 8, 3600000);
      const v = z
        .object({
          email: z.string().trim().email().max(254),
          subject: z.string().trim().min(3).max(140),
          body: z
            .string()
            .trim()
            .min(10, "Please include at least 10 characters.")
            .max(6000),
        })
        .parse(b);
      const u = await currentUser();
      const id = randomUUID();
      await db.insert(s.support).values({ ...v, id, userId: u?.id || null });
      return Response.json({
        ok: true,
        reference: id.slice(0, 8).toUpperCase(),
      });
    }
    const u = await requireUser();
    await limit(`portal:${u.id}`, 40);
    if (b.action === "discuss") {
      if (b.approved !== true)
        throw new AppError("Confirm that your name and post may be shared.");
      const [p] = await db
        .select()
        .from(s.profiles)
        .where(eq(s.profiles.userId, u.id));
      await db.insert(s.discussions).values({
        id: randomUUID(),
        userId: u.id,
        courseId: z.string().max(60).parse(b.courseId),
        author: p.name,
        body: z.string().trim().min(5).max(3000).parse(b.body),
      });
      return Response.json({ ok: true });
    }
    if (b.action === "remove-post") {
      await db
        .delete(s.discussions)
        .where(
          and(
            eq(s.discussions.id, z.string().parse(b.id)),
            eq(s.discussions.userId, u.id),
          ),
        );
      return Response.json({ ok: true });
    }
    if (u.role !== "admin")
      throw new AppError("Administrator access is required.", 403);
    const id = z.string().max(100).parse(b.id);
    if (b.action === "resolve")
      await db
        .update(s.support)
        .set({ status: "Resolved" })
        .where(eq(s.support.id, id));
    else if (b.action === "publish")
      await db
        .update(s.courses)
        .set({ published: z.boolean().parse(b.published) })
        .where(eq(s.courses.id, id));
    else if (b.action === "edit-course") {
      const fields = z
        .object({
          title: z.string().trim().min(3).max(140),
          description: z.string().trim().min(10).max(1500),
        })
        .parse(b);
      await db.update(s.courses).set(fields).where(eq(s.courses.id, id));
    } else if (b.action === "plan") {
      if (id !== "free" || b.monthly !== 0)
        throw new AppError(
          "Paid billing is not enabled. Only the free plan allowance can be configured.",
        );
      await ensureCatalog();
      await db
        .update(s.plans)
        .set({
          monthly: z.number().int().min(-1).max(2000000000).parse(b.monthly),
          limit: z.number().int().min(1).max(1000000).parse(b.limit),
        })
        .where(eq(s.plans.id, id));
    } else if (b.action === "revoke") {
      if (id === u.id)
        throw new AppError("Use your profile to sign out of this session.");
      await db.delete(s.sessions).where(eq(s.sessions.userId, id));
    } else throw new AppError("Unknown action.");
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
