import "server-only";
import { and,eq,asc,desc,sql } from "drizzle-orm";
import { db } from "@/db";
import { financialWindow,inventorySummary } from "@/server/business/queries";
import { indiaDate } from "@/lib/business";
import * as s from "@/db/schema";
import { AppError } from "@/server/security";
import {
formatPaise,
percentChange,
resolveWindow,
type EvidenceFact,
type EvidencePack,
type IntelligenceScope,
type PeriodPreset,
} from "@/lib/intelligence";
export type ContextRequest = {
  scope: IntelligenceScope;
  period: PeriodPreset;
  projectId?: string;
  lessonId?: string;
};
/** Only call with an owner established by requireUser(). Selectors never determine ownership. */
export async function collectEvidence(
  owner: string,
  request: ContextRequest,
  purpose: "local" | "provider",
  at = new Date(),
) {
  return db.transaction(
    async (tx) => {
      const [profile] = await tx
        .select({ workspace: s.profiles.organization, prefs: s.profiles.prefs })
        .from(s.profiles)
        .where(eq(s.profiles.userId, owner))
        .limit(1);
      if (!profile) throw new AppError("Workspace unavailable.", 403);
      const period = {
        ...resolveWindow(
          request.period,
          request.scope === "business"
            ? new Date(indiaDate(0, at) + "T12:00:00Z")
            : at,
        ),
        timezone: request.scope === "business" ? "Asia/Kolkata" : "UTC",
      };
      const asOf = at.toISOString();
      const snapshot: EvidencePack = {
        scope: request.scope,
        workspace: profile.workspace,
        asOf,
        period,
        shared: purpose === "provider" && profile.prefs.aiContext,
        facts: [],
        limitations: [],
      };
      if (purpose === "provider" && !profile.prefs.aiContext) {
        snapshot.workspace = "Private workspace";
        snapshot.limitations.push(
          "Workspace sharing is off. No business, learning, project, task, or memory records are supplied. Do not answer account-specific questions from assumptions.",
        );
        return { snapshot, memory: "", level: "" };
      }
      if (request.projectId || request.lessonId)
        snapshot.selection = {
          ...(request.projectId ? { projectId: request.projectId } : {}),
          ...(request.lessonId ? { lessonId: request.lessonId } : {}),
        };
      const selected = `${period.start} – ${period.end} ${period.timezone}`,
        previous = `${period.previousStart} – ${period.previousEnd} ${period.timezone}`,
        current = `Current at ${asOf} (not a historical balance)`;
      const add = (
        id: string,
        label: string,
        value: string,
        unit: EvidenceFact["unit"],
        source: string,
        href: string,
        calculation: string,
        coverage: string,
        recordCount: number,
        extra: Partial<Pick<EvidenceFact, "basis" | "recordIds">> = {},
      ) =>
        snapshot.facts.push({
          id,
          label,
          value,
          unit,
          basis: "Calculated",
          source,
          href,
          calculation,
          coverage,
          recordCount,
          ...extra,
        });
      if (request.scope === "business") {
        const {
          current: c,
          previous: p,
          customers,
        } = await financialWindow(tx, owner, period);
        const inv = await inventorySummary(tx, owner);
        const inr = (n: number) => formatPaise(BigInt(n));
        const metrics = (
          prefix: string,
          label: string,
          table: string,
          href: string,
          sum: number,
          prior: number,
          n: number,
          pn: number,
        ) => {
          add(
            prefix + ".total",
            label,
            inr(sum),
            "INR",
            table,
            href,
            prefix === "sales"
              ? `Recorded sales ${inr(c.grossSales)} less returns/cancellation credits ${inr(c.credits)}. All matching records included.`
              : `Sum of ${n} active operating expense amounts in paise ÷ 100.`,
            selected,
            n,
          );
          add(
            prefix + ".count",
            table + " records",
            String(n),
            "count",
            table,
            href,
            "Count of source documents in the period.",
            selected,
            n,
          );
          add(
            prefix + ".previous",
            "Previous " + label.toLowerCase(),
            inr(prior),
            "INR",
            table,
            href,
            `Equivalent calculation over the preceding ${period.days} days.`,
            previous,
            pn,
          );
          add(
            prefix + ".change",
            label + " change",
            inr(sum - prior),
            "INR",
            table,
            href,
            `${inr(sum)} − ${inr(prior)}.`,
            selected + " vs " + previous,
            n + pn,
          );
          const pc =
            prior > 0 ? percentChange(BigInt(sum), BigInt(prior)) : null;
          if (pc !== null)
            add(
              prefix + ".percent",
              label + " percentage change",
              pc,
              "percent",
              table,
              href,
              `(${inr(sum)} − ${inr(prior)}) ÷ ${inr(prior)} × 100.`,
              selected + " vs " + previous,
              n + pn,
            );
          else
            snapshot.limitations.push(
              `No percentage trend for ${label}: prior recorded total is zero or negative.`,
            );
        };
        metrics(
          "sales",
          "Net recorded sales",
          "Sales ledger",
          "/business/sales",
          c.netSales,
          p.netSales,
          c.saleCount + c.creditCount,
          p.saleCount + p.creditCount,
        );
        metrics(
          "expenses",
          "Recorded operating expenses",
          "Expense ledger",
          "/business/expenses",
          c.expenses,
          p.expenses,
          c.expenseCount,
          p.expenseCount,
        );
        add(
          "cash.surplus",
          "Net sales less operating expenses",
          inr(c.netSales - c.expenses),
          "INR",
          "Sales and expenses",
          "/business/analytics",
          `${inr(c.netSales)} − ${inr(c.expenses)}. Not gross profit or a cash-flow statement.`,
          selected,
          c.saleCount + c.creditCount + c.expenseCount,
        );
        add(
          "sales.credits",
          "Sales returns and cancellation credits",
          inr(c.credits),
          "INR",
          "Sales credits",
          "/business/returns",
          "Sum of credit amounts by credit date. No external refund is executed.",
          selected,
          c.creditCount,
        );
        if (c.cogs !== null && c.grossProfit !== null) {
          add(
            "cost.cogs",
            "Cost of goods sold",
            inr(c.cogs),
            "INR",
            "Sale cost snapshots and credits",
            "/business/analytics",
            "FIFO historical costs (or documented direct service costs) less original cost of units returned.",
            selected,
            c.saleCount + c.creditCount,
          );
          add(
            "profit.gross",
            "Gross profit",
            inr(c.grossProfit),
            "INR",
            "Sales, FIFO costs, credits",
            "/business/analytics",
            `${inr(c.netSales)} net sales − ${inr(c.cogs)} net COGS. Operating expenses are not subtracted.`,
            selected,
            c.saleCount + c.creditCount,
          );
          if (c.grossMargin !== null)
            add(
              "margin.gross",
              "Gross margin",
              c.grossMargin.toFixed(1) + "%",
              "percent",
              "Gross margin report",
              "/business/analytics",
              `${inr(c.grossProfit)} ÷ ${inr(c.netSales)} × 100.`,
              selected,
              c.saleCount + c.creditCount,
            );
        } else
          snapshot.limitations.push(
            `Gross profit, COGS and margin are unknown: ${c.unknownUnits} units in the period lack documented cost. Never infer purchase cost from selling price.`,
          );
        add(
          "stock.products",
          "Catalog products",
          String(inv.products),
          "count",
          "Product inventory",
          "/business/inventory",
          "Count of active products.",
          current,
          inv.products,
        );
        add(
          "stock.units",
          "Units on hand",
          String(inv.units),
          "count",
          "Product inventory",
          "/business/inventory",
          "Sum of on-hand units.",
          current,
          inv.products,
        );
        add(
          "stock.value",
          "Stock at listed selling prices",
          inr(inv.listedValue),
          "INR",
          "Product inventory",
          "/business/inventory",
          "Sum of quantity × listed selling price. Not acquisition cost.",
          current,
          inv.products,
        );
        if (inv.atCost !== null)
          add(
            "stock.cost",
            "Stock at recorded FIFO cost",
            inr(inv.atCost),
            "INR",
            "Cost layers",
            "/business/analytics",
            "Remaining FIFO units × their recorded acquisition costs.",
            current,
            inv.products,
          );
        else
          snapshot.limitations.push(
            `${inv.unknownUnits} on-hand units lack a documented cost. Do not invent a complete inventory cost valuation.`,
          );
        add(
          "stock.low",
          "Products at or below reorder point",
          String(inv.low),
          "count",
          "Product inventory",
          "/business/inventory",
          "Count where stock quantity ≤ the configured threshold, preserving zero.",
          current,
          inv.products,
        );
        inv.lowItems.forEach((v, i) =>
          add(
            "stock.item" + (i + 1),
            v.title,
            `${v.quantity} units on hand (reorder at ${v.threshold})`,
            "text",
            "Product inventory",
            "/business/inventory",
            "Current recorded stock and reorder point; not a predicted stockout date.",
            current,
            1,
            { basis: "Recorded", recordIds: [v.id] },
          ),
        );
        const top = c.topProducts.filter((p) => p.units > 0);
        [...top]
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 5)
          .forEach((v, i) =>
            add(
              "item.revenue" + (i + 1),
              "Net sales: " + v.name,
              inr(v.amount),
              "INR",
              "Sales and credits",
              "/business/analytics",
              "Sales less credits by stable product ID; unlinked services are grouped by the recorded name.",
              selected,
              c.saleCount + c.creditCount,
            ),
          );
        top
          .slice(0, 5)
          .forEach((v, i) =>
            add(
              "item.units" + (i + 1),
              "Net units: " + v.name,
              String(v.units),
              "count",
              "Sales and credits",
              "/business/analytics",
              "Sold units less credited units, ranked by quantity.",
              selected,
              c.saleCount + c.creditCount,
            ),
          );
        c.expenseCategories
          .slice(0, 5)
          .forEach((v, i) =>
            add(
              "cost.category" + (i + 1),
              "Expense category: " + v.name,
              inr(v.amount),
              "INR",
              "Expense ledger",
              "/business/expenses",
              "Sum of saved operating expenses in this category.",
              selected,
              c.expenseCount,
            ),
          );
        add(
          "customers.repeat",
          "Repeat purchasing customers",
          String(customers.repeat),
          "count",
          "Linked sales",
          "/business/customers",
          "Customers with at least two retained purchases in the selected period; walk-in sales excluded.",
          selected,
          customers.buying,
        );
        snapshot.limitations.push(
          "All dates use Asia/Kolkata business days. Receipts do not prove bank settlement. Inventory receipts are not operating expenses. Gross profit is not net profit. Inventory levels are current; a shortage threshold is not a demand forecast. No customer or supplier contact information is shared.",
        );
      } else if (request.scope === "personal") {
        const [counts] = await tx
          .select({
            open: sql<number>`count(*) filter(where ${s.tasks.status} <> 'Done')::int`,
            done: sql<number>`count(*) filter(where ${s.tasks.status} = 'Done')::int`,
          })
          .from(s.tasks)
          .where(eq(s.tasks.userId, owner));
        add(
          "tasks.open",
          "Open tasks",
          String(counts.open),
          "count",
          "Task list",
          "/tasks",
          "Count of your tasks not marked Done.",
          current,
          counts.open,
        );
        add(
          "tasks.done",
          "Completed tasks",
          String(counts.done),
          "count",
          "Task list",
          "/tasks",
          "Count of your tasks marked Done.",
          current,
          counts.done,
        );
        const tasks = await tx
          .select({ id: s.tasks.id, title: s.tasks.title, date: s.tasks.date })
          .from(s.tasks)
          .where(
            and(eq(s.tasks.userId, owner), sql`${s.tasks.status} <> 'Done'`),
          )
          .orderBy(asc(s.tasks.date), asc(s.tasks.id))
          .limit(8);
        tasks.forEach((t, i) =>
          add(
            "task.item" + (i + 1),
            t.title,
            t.date,
            "date",
            "Task list",
            "/tasks",
            "Saved due date; earliest eight open tasks shown.",
            current,
            1,
            { basis: "Recorded", recordIds: [t.id] },
          ),
        );
        const projects = await tx
          .select({
            id: s.projects.id,
            title: s.projects.title,
            status: s.projects.status,
            body: s.projects.body,
          })
          .from(s.projects)
          .where(
            and(
              eq(s.projects.userId, owner),
              request.projectId
                ? eq(s.projects.id, request.projectId)
                : undefined,
            ),
          )
          .orderBy(desc(s.projects.createdAt), asc(s.projects.id))
          .limit(request.projectId ? 1 : 5);
        if (request.projectId && !projects.length)
          throw new AppError("Project not found in your workspace.", 404);
        projects.forEach((p, i) =>
          add(
            "project.item" + (i + 1),
            p.title,
            `${p.status}${request.projectId ? " · " + p.body.slice(0, 1500) : ""}`,
            "text",
            "My projects",
            "/projects/" + p.id,
            "Saved project details. Progress is self-reported.",
            current,
            1,
            { basis: "Recorded", recordIds: [p.id] },
          ),
        );
        snapshot.limitations.push(
          "Personal scope includes task counts, up to eight open task titles and dates, and up to five project titles and statuses. A selected project includes up to 1,500 characters of its brief. No business records, customer contacts, or note bodies are included.",
        );
      } else {
        const rows = await tx
          .select({
            id: s.courses.id,
            title: s.courses.title,
            lessons: sql<number>`(select count(*)::int from ${s.lessons} where ${s.lessons.courseId}=${s.courses.id})`,
            completed: sql<number>`(select count(*)::int from ${s.completions} where ${s.completions.courseId}=${s.courses.id} and ${s.completions.userId}=${owner})`,
          })
          .from(s.enrollments)
          .innerJoin(s.courses, eq(s.enrollments.courseId, s.courses.id))
          .where(
            and(eq(s.enrollments.userId, owner), eq(s.courses.published, true)),
          )
          .orderBy(asc(s.courses.title))
          .limit(12);
        rows.forEach((c, i) =>
          add(
            "course.item" + (i + 1),
            c.title,
            `${c.completed} of ${c.lessons} lessons completed`,
            "text",
            "My learning",
            "/learn/" + c.id,
            "Stored lesson completions for this enrollment divided by its lesson count.",
            current,
            c.completed,
            { basis: "Recorded", recordIds: [c.id] },
          ),
        );
        if (request.lessonId) {
          const [l] = await tx
            .select({
              id: s.lessons.id,
              courseId: s.lessons.courseId,
              title: sql<string>`${s.lessons.content}->>'title'`,
              explanation: sql<string>`${s.lessons.content}->>'explanation'`,
              exercise: sql<string>`${s.lessons.content}->>'exercise'`,
              hint: sql<string>`${s.lessons.content}->>'hint'`,
            })
            .from(s.lessons)
            .innerJoin(s.courses, eq(s.courses.id, s.lessons.courseId))
            .where(
              and(
                eq(s.lessons.id, request.lessonId),
                eq(s.courses.published, true),
              ),
            )
            .limit(1);
          if (!l) throw new AppError("Published lesson not found.", 404);
          add(
            "lesson.selected",
            l.title,
            [l.explanation, l.exercise, l.hint].join("\n").slice(0, 2200),
            "text",
            "Published lesson",
            "/learn/" + l.courseId,
            "Authored lesson explanation, exercise, and hint. Not a business record or a grading key.",
            current,
            1,
            { basis: "Recorded", recordIds: [l.id] },
          );
        }
        snapshot.limitations.push(
          "Up to twelve of your published-course enrollments are shown. No other learners’ progress or grading keys are included.",
        );
      }
      return {
        snapshot,
        memory:
          purpose === "provider" ? profile.prefs.memory.slice(0, 1500) : "",
        level: profile.prefs.level,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
