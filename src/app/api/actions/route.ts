import { randomUUID } from "node:crypto";
import { z } from "zod";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { executeBusiness } from "@/server/business/commands";
import { performance as businessPerformance } from "@/server/business/queries";
import { indiaDate } from "@/lib/business";
import { money } from "@/lib/types";
import * as s from "@/db/schema";
import { kinds, day, defaults } from "@/lib/types";
import {
  readBody,
  requireUser,
  fail,
  limit,
  AppError,
} from "@/server/security";
const id = z.string().min(1).max(100);
const line = z.string().trim().min(1, "Please enter a title.").max(180);
const validDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
  .refine(
    (d) =>
      !Number.isNaN(Date.parse(d)) &&
      new Date(d).toISOString().slice(0, 10) === d,
    "Choose a valid calendar date.",
  );
const entry = z.object({
  kind: z.enum(kinds),
  id: id.optional(),
  title: line,
  body: z.string().max(50000).default(""),
  category: z.string().trim().max(80).default("General"),
  status: z.string().max(32).default("Active"),
  amount: z.number().int().min(0).max(2000000000).default(0),
  quantity: z.number().int().min(0).max(1000000).default(1),
  date: validDate.default(day),
  meta: z
    .record(
      z.string().max(50),
      z.union([z.string().max(2000), z.number().finite(), z.boolean()]),
    )
    .default({}),
});
export async function POST(req: Request) {
  try {
    const u = await requireUser();
    await limit(`edit:${u.id}`, 100);
    const b = await readBody(req);
    let resultId = "";
    if (b.action === "save") {
      const v = entry.parse(b.entry);
      const { id: recordId, kind, ...fields } = v;
      const key = b.requestId || req.headers.get("Idempotency-Key");
      if (
        kind === "product" ||
        kind === "sale" ||
        kind === "expense" ||
        kind === "customer"
      ) {
        const common = { title: v.title, category: v.category, body: v.body };
        const postingDate = b.entry.date === undefined ? indiaDate() : v.date;
        const cmd =
          kind === "product"
            ? {
                type: "product.save",
                ...common,
                id: recordId,
                price: v.amount,
                quantity: v.quantity,
                threshold: v.meta.threshold ?? 5,
                openingUnitCost: v.meta.openingUnitCost ?? null,
              }
            : kind === "sale"
              ? {
                  type: "sale.record",
                  title: v.title,
                  quantity: v.quantity,
                  amount: v.amount,
                  date: postingDate,
                  category: v.category,
                  productId: v.meta.productId || null,
                  customerId: v.meta.customerId || null,
                  directCost: v.meta.directCostMinor ?? null,
                  expectedUnitPrice: v.meta.expectedUnitPrice,
                }
              : kind === "expense"
                ? {
                    type: "expense.save",
                    ...common,
                    id: recordId,
                    amount: v.amount,
                    date: postingDate,
                  }
                : {
                    type: "customer.save",
                    ...common,
                    id: recordId,
                    email: v.meta.email || "",
                    phone: v.meta.phone || "",
                  };
        if (kind === "sale" && recordId)
          throw new AppError(
            "Posted sales cannot be edited. Use a return or cancellation.",
            409,
          );
        return Response.json(await executeBusiness(u.id, key, cmd));
      }
      const table = s.tables[kind];
      if (
        kind === "project" &&
        (!Number.isFinite(Number(fields.meta.progress ?? 0)) ||
          Number(fields.meta.progress ?? 0) < 0 ||
          Number(fields.meta.progress ?? 0) > 100)
      )
        throw new AppError("Progress must be between 0 and 100.");
      if (recordId) {
        const [row] = await db
          .update(table)
          .set(fields)
          .where(and(eq(table.userId, u.id), eq(table.id, recordId)))
          .returning({ id: table.id });
        if (!row) throw new AppError("Record not found.", 404);
        resultId = row.id;
      } else {
        resultId = randomUUID();
        await db
          .insert(table)
          .values({ ...fields, id: resultId, userId: u.id });
      }
    } else if (b.action === "delete") {
      const kind = z.enum(kinds).parse(b.kind);
      const rid = id.parse(b.id);
      if (kind === "sale")
        throw new AppError(
          "Posted sales cannot be deleted. Record a return or cancellation with a reason.",
          409,
        );
      if (kind === "product" || kind === "expense" || kind === "customer")
        return Response.json(
          await executeBusiness(
            u.id,
            b.requestId || req.headers.get("Idempotency-Key"),
            {
              type: "record.archive",
              entity: kind,
              id: rid,
              reason: b.reason,
              confirmed: b.confirmed,
            },
          ),
        );
      const table = s.tables[kind];
      const [r] = await db
        .delete(table)
        .where(and(eq(table.id, rid), eq(table.userId, u.id)))
        .returning({ id: table.id });
      if (!r) throw new AppError("Record not found.", 404);
    } else if (b.action === "order-status") {
      return Response.json(
        await executeBusiness(
          u.id,
          b.requestId || req.headers.get("Idempotency-Key"),
          { type: "order.status", saleId: b.id, status: b.status },
        ),
      );
    } else if (b.action === "task-status") {
      const [r] = await db
        .update(s.tasks)
        .set({ status: z.enum(["Open", "Done"]).parse(b.status) })
        .where(and(eq(s.tasks.id, id.parse(b.id)), eq(s.tasks.userId, u.id)))
        .returning({ id: s.tasks.id });
      if (!r) throw new AppError("Task not found.", 404);
    } else if (b.action === "preferences") {
      const prefs = z
        .object({
          theme: z.enum(["light", "dark"]),
          business: z.boolean(),
          learning: z.boolean(),
          personal: z.boolean(),
          showTasks: z.boolean(),
          goal: z.number().int().min(1).max(10),
          memory: z.string().max(3000),
          aiContext: z.boolean(),
          notificationsRead: z.string().max(40),
          level: z.enum(["Beginner", "Intermediate", "Advanced"]),
        })
        .partial()
        .strict()
        .parse(b.prefs);
      const [p] = await db
        .select()
        .from(s.profiles)
        .where(eq(s.profiles.userId, u.id));
      await db
        .update(s.profiles)
        .set({ prefs: { ...defaults, ...p.prefs, ...prefs } })
        .where(eq(s.profiles.userId, u.id));
    } else if (b.action === "profile") {
      const v = z
        .object({
          name: z.string().trim().min(2).max(80),
          profession: z.string().trim().max(120),
          organization: z.string().trim().min(1).max(80),
        })
        .parse(b);
      await db.update(s.profiles).set(v).where(eq(s.profiles.userId, u.id));
    } else if (b.action === "enroll") {
      const cid = id.parse(b.courseId);
      const [course] = await db
        .select()
        .from(s.courses)
        .where(and(eq(s.courses.id, cid), eq(s.courses.published, true)));
      if (!course) throw new AppError("Course is not available.", 404);
      await db
        .insert(s.enrollments)
        .values({ userId: u.id, courseId: cid })
        .onConflictDoNothing();
    } else if (b.action === "complete-lesson") {
      const v = z
        .object({
          courseId: id,
          lessonId: id,
          answer: z.number().int().min(0).max(10),
          submission: z
            .string()
            .trim()
            .min(
              15,
              "Add at least 15 characters about your practical exercise.",
            )
            .max(5000),
        })
        .parse(b);
      const [enrollment] = await db
        .select()
        .from(s.enrollments)
        .where(
          and(
            eq(s.enrollments.userId, u.id),
            eq(s.enrollments.courseId, v.courseId),
          ),
        );
      if (!enrollment) throw new AppError("Enroll in this course first.", 403);
      const [lesson] = await db
        .select({ content: s.lessons.content })
        .from(s.lessons)
        .innerJoin(
          s.courses,
          and(
            eq(s.courses.id, s.lessons.courseId),
            eq(s.courses.published, true),
          ),
        )
        .where(
          and(eq(s.lessons.id, v.lessonId), eq(s.lessons.courseId, v.courseId)),
        );
      if (!lesson) throw new AppError("Lesson not found.", 404);
      if (v.answer !== lesson.content.answer)
        throw new AppError(`Not quite. Hint: ${lesson.content.hint}`);
      await db
        .insert(s.completions)
        .values({ ...v, userId: u.id })
        .onConflictDoNothing();
    } else if (b.action === "conversation") {
      const condition = and(
        eq(s.conversations.id, id.parse(b.id)),
        eq(s.conversations.userId, u.id),
      );
      const rows =
        b.operation === "delete"
          ? await db
              .delete(s.conversations)
              .where(condition)
              .returning({ id: s.conversations.id })
          : await db
              .update(s.conversations)
              .set({ title: line.parse(b.title) })
              .where(condition)
              .returning({ id: s.conversations.id });
      if (!rows.length) throw new AppError("Conversation not found.", 404);
    } else if (b.action === "run-workflow") {
      const [w] = await db
        .select()
        .from(s.workflows)
        .where(
          and(eq(s.workflows.id, id.parse(b.id)), eq(s.workflows.userId, u.id)),
        );
      if (!w) throw new AppError("Workflow not found.", 404);
      if (b.approved !== true)
        throw new AppError("Approve the local action first.");
      let lines: string[] = [];
      if (w.category === "Stock review") {
        const products = await db
          .select()
          .from(s.products)
          .where(
            and(eq(s.products.userId, u.id), ne(s.products.status, "Archived")),
          );
        lines = products
          .filter((p) => p.quantity <= Number(p.meta.threshold ?? 5))
          .map(
            (p) =>
              `${p.title}: ${p.quantity} units remaining (threshold ${p.meta.threshold ?? 5})`,
          );
      } else if (w.category === "Daily plan") {
        const tasks = await db
          .select()
          .from(s.tasks)
          .where(and(eq(s.tasks.userId, u.id), ne(s.tasks.status, "Done")));
        lines = tasks.map((t) => `• ${t.title} — ${t.date}`);
      } else if (w.category === "Weekly business report") {
        const r = await businessPerformance(u.id, "week");
        lines = [
          `Business report · ${r.window.start} to ${r.window.end} (IST)`,
          `Net sales: ${money(r.current.netSales)}`,
          `Sales credits: ${money(r.current.credits)}`,
          `COGS: ${r.current.cogs === null ? "Unavailable — incomplete cost basis" : money(r.current.cogs)}`,
          `Gross profit: ${r.current.grossProfit === null ? "Unavailable — incomplete cost basis" : money(r.current.grossProfit)}`,
          `Operating expenses: ${money(r.current.expenses)}`,
          "Source: saved sales, credits, FIFO costs, and expenses. Purchases are not expensed twice.",
        ];
      } else throw new AppError("Unsupported workflow template.");
      await db.insert(s.notes).values({
        id: randomUUID(),
        userId: u.id,
        title: `${w.title} · ${day()}`,
        body: lines.join("\n") || "No matching records for this report.",
        category: "Workflow output",
        date: day(),
      });
    } else throw new AppError("Unknown workspace action.");
    return Response.json({ ok: true, id: resultId });
  } catch (e) {
    return fail(e);
  }
}
