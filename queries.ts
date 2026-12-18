import "server-only";
import { and, eq, ne, gte, lte, asc, desc, count, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import {
  businessWindow,
  indiaDate,
  periodFinancials,
  saleEvents,
  pct,
  safeMinor,
  type BusinessPeriod,
  type Reversal,
  type BusinessReport,
} from "@/lib/business";
import type { BusinessTx } from "./commands";
export function asCredit(row: typeof s.saleCredits.$inferSelect): Reversal {
  return {
    id: row.id,
    saleId: row.saleId,
    type: row.type as Reversal["type"],
    recoverCost: row.recoverCost,
    title: row.title,
    productId: row.productId,
    customerId: row.customerId,
    quantity: row.quantity,
    amount: row.amount,
    knownCost: row.knownCost,
    unknownUnits: row.unknownUnits,
    date: row.date,
    reason: row.reason,
  };
}
export async function financialWindow(
  tx: BusinessTx,
  owner: string,
  window: {
    start: string;
    end: string;
    previousStart: string;
    previousEnd: string;
  },
) {
  const sales = await tx
    .select({
      id: s.sales.id,
      title: s.sales.title,
      date: s.sales.date,
      amount: s.sales.amount,
      quantity: s.sales.quantity,
      productId: sql<
        string | null
      >`coalesce(${s.saleCosts.productId},${s.sales.meta}->>'productId')`,
      customerId: sql<
        string | null
      >`coalesce(${s.saleCosts.customerId},${s.sales.meta}->>'customerId')`,
      cost: s.saleCosts.knownCost,
      unknown: s.saleCosts.unknownUnits,
    })
    .from(s.sales)
    .leftJoin(
      s.saleCosts,
      and(eq(s.saleCosts.saleId, s.sales.id), eq(s.saleCosts.userId, owner)),
    )
    .where(
      and(
        eq(s.sales.userId, owner),
        gte(s.sales.date, window.previousStart),
        lte(s.sales.date, window.end),
      ),
    );
  const credits = await tx
    .select()
    .from(s.saleCredits)
    .where(
      and(
        eq(s.saleCredits.userId, owner),
        gte(s.saleCredits.date, window.previousStart),
        lte(s.saleCredits.date, window.end),
      ),
    );
  const expenses = await tx
    .select({
      amount: s.expenses.amount,
      category: s.expenses.category,
      date: s.expenses.date,
    })
    .from(s.expenses)
    .where(
      and(
        eq(s.expenses.userId, owner),
        ne(s.expenses.status, "Archived"),
        gte(s.expenses.date, window.previousStart),
        lte(s.expenses.date, window.end),
      ),
    );
  const events = saleEvents(
    sales.map((v) => ({
      ...v,
      kind: "sale" as const,
      meta: {
        productId: v.productId || "",
        customerId: v.customerId || "",
        knownCostMinor: v.cost ?? 0,
        unknownCostUnits: v.unknown ?? v.quantity,
      },
    })),
    credits.map(asCredit),
  );
  const current = periodFinancials(events, expenses, window.start, window.end),
    previous = periodFinancials(
      events,
      expenses,
      window.previousStart,
      window.previousEnd,
    );
  const retained = new Map<string, { qty: number; customer: string }>();
  for (const sale of sales) {
    if (sale.date >= window.start && sale.customerId)
      retained.set(sale.id, { qty: sale.quantity, customer: sale.customerId });
  }
  for (const r of credits) {
    const original = retained.get(r.saleId);
    if (original) original.qty -= r.quantity;
  }
  const visits = new Map<string, number>();
  for (const x of retained.values())
    if (x.qty > 0) visits.set(x.customer, (visits.get(x.customer) || 0) + 1);
  const repeat = [...visits.values()].filter((n) => n >= 2).length;
  return {
    current,
    previous,
    customers: { buying: visits.size, repeat, rate: pct(repeat, visits.size) },
  };
}
export async function inventorySummary(tx: BusinessTx, owner: string) {
  const [p] = await tx
    .select({
      products: count(),
      listedValue: sql<string>`coalesce(sum(${s.products.quantity}::numeric*${s.products.amount}),0)::text`,
      units: sql<string>`coalesce(sum(${s.products.quantity}),0)::text`,
    })
    .from(s.products)
    .where(
      and(eq(s.products.userId, owner), ne(s.products.status, "Archived")),
    );
  const [lot] = await tx
    .select({
      knownValue: sql<string>`coalesce(sum(${s.costLots.remaining}::numeric*${s.costLots.unitCost}),0)::text`,
      knownUnits: sql<string>`coalesce(sum(${s.costLots.remaining}) filter(where ${s.costLots.unitCost} is not null),0)::text`,
    })
    .from(s.costLots)
    .innerJoin(
      s.products,
      and(
        eq(s.products.id, s.costLots.productId),
        eq(s.products.userId, owner),
      ),
    )
    .where(
      and(eq(s.costLots.userId, owner), ne(s.products.status, "Archived")),
    );
  const threshold = sql`case when ${s.products.meta}->>'threshold' is null then 5 when ${s.products.meta}->>'threshold' ~ '^[0-9]{1,10}$' then (${s.products.meta}->>'threshold')::numeric else null end`;
  const cond = and(
    eq(s.products.userId, owner),
    ne(s.products.status, "Archived"),
    sql`${s.products.quantity}<=${threshold}`,
  );
  const [{ low }] = await tx
    .select({ low: count() })
    .from(s.products)
    .where(cond);
  const lowItems = await tx
    .select({
      id: s.products.id,
      title: s.products.title,
      quantity: s.products.quantity,
      threshold: sql<number>`(${threshold})::int`,
    })
    .from(s.products)
    .where(cond)
    .orderBy(asc(s.products.quantity), asc(s.products.id))
    .limit(8);
  const units = safeMinor(Number(p.units)),
    knownValue = safeMinor(Number(lot.knownValue)),
    unknownUnits = units - safeMinor(Number(lot.knownUnits));
  if (unknownUnits < 0)
    throw new Error("Inventory cost reconciliation required.");
  return {
    products: p.products,
    listedValue: safeMinor(Number(p.listedValue)),
    units,
    low,
    knownValue,
    unknownUnits,
    atCost: unknownUnits ? null : knownValue,
    lowItems,
  };
}
export async function performance(
  owner: string,
  period: BusinessPeriod,
): Promise<BusinessReport> {
  const at = new Date(),
    window = businessWindow(period, indiaDate(0, at));
  return db.transaction(
    async (tx) => {
      const financial = await financialWindow(tx, owner, window);
      const inventory = await inventorySummary(tx, owner);
      const [p] = await tx
        .select({
          count: count(),
          amount: sql<string>`coalesce(sum(${s.purchases.amount}),0)::text`,
        })
        .from(s.purchases)
        .where(
          and(
            eq(s.purchases.userId, owner),
            gte(s.purchases.date, window.start),
            lte(s.purchases.date, window.end),
          ),
        );
      return {
        period,
        window,
        asOf: at.toISOString(),
        ...financial,
        inventory,
        purchases: { count: p.count, amount: safeMinor(Number(p.amount)) },
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
export async function businessList(
  owner: string,
  view: "suppliers" | "purchases" | "movements" | "returns" | "audit",
  page: number,
  q: string,
  productId?: string,
) {
  const limit = 25,
    offset = (page - 1) * limit;
  const term = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
  return db.transaction(
    async (tx) => {
      if (view === "suppliers") {
        const t = s.suppliers,
          c = and(
            eq(t.userId, owner),
            ne(t.status, "Archived"),
            q ? sql`${t.name} ilike ${term}` : undefined,
          );
        const [{ total }] = await tx
          .select({ total: count() })
          .from(t)
          .where(c);
        const rows = await tx
          .select({
            id: t.id,
            name: t.name,
            email: t.email,
            contact: t.contact,
            phone: t.phone,
            notes: t.notes,
            status: t.status,
          })
          .from(t)
          .where(c)
          .orderBy(asc(t.name), asc(t.id))
          .limit(limit)
          .offset(offset);
        return { rows, total, page, limit };
      }
      if (view === "purchases") {
        const t = s.purchases,
          c = and(
            eq(t.userId, owner),
            productId ? eq(t.productId, productId) : undefined,
            q
              ? sql`(${t.reference} ilike ${term} or ${t.productName} ilike ${term} or ${t.supplierName} ilike ${term})`
              : undefined,
          );
        const [{ total }] = await tx
          .select({ total: count() })
          .from(t)
          .where(c);
        const rows = await tx
          .select({
            id: t.id,
            productId: t.productId,
            supplierId: t.supplierId,
            productName: t.productName,
            supplierName: t.supplierName,
            reference: t.reference,
            date: t.date,
            quantity: t.quantity,
            unitCost: t.unitCost,
            amount: t.amount,
            notes: t.notes,
          })
          .from(t)
          .where(c)
          .orderBy(desc(t.date), desc(t.createdAt), desc(t.id))
          .limit(limit)
          .offset(offset);
        return { rows, total, page, limit };
      }
      if (view === "returns") {
        const t = s.saleCredits,
          c = and(
            eq(t.userId, owner),
            q
              ? sql`(${t.title} ilike ${term} or ${t.reason} ilike ${term})`
              : undefined,
          );
        const [{ total }] = await tx
          .select({ total: count() })
          .from(t)
          .where(c);
        const rows = await tx
          .select()
          .from(t)
          .where(c)
          .orderBy(desc(t.date), desc(t.createdAt), desc(t.id))
          .limit(limit)
          .offset(offset);
        return { rows: rows.map(asCredit), total, page, limit };
      }
      if (view === "movements") {
        const t = s.inventoryLog,
          c = and(
            eq(t.userId, owner),
            productId ? eq(t.productId, productId) : undefined,
            q
              ? sql`(${t.productName} ilike ${term} or ${t.reason} ilike ${term})`
              : undefined,
          );
        const [{ total }] = await tx
          .select({ total: count() })
          .from(t)
          .where(c);
        const rows = await tx
          .select({
            id: t.id,
            productId: t.productId,
            productName: sql<string>`coalesce(${t.productName},${s.products.title},'Historical product')`,
            type: t.movementType,
            change: t.change,
            before: t.beforeQty,
            after: t.afterQty,
            reason: t.reason,
            referenceId: t.referenceId,
            date: sql<string>`coalesce(${t.businessDate},to_char(${t.createdAt} at time zone 'Asia/Kolkata','YYYY-MM-DD'))`,
            createdAt: t.createdAt,
          })
          .from(t)
          .leftJoin(
            s.products,
            and(eq(s.products.id, t.productId), eq(s.products.userId, owner)),
          )
          .where(c)
          .orderBy(desc(t.createdAt), desc(t.id))
          .limit(limit)
          .offset(offset);
        return { rows, total, page, limit };
      }
      const t = s.businessCommands,
        c = and(
          eq(t.userId, owner),
          q
            ? sql`(${t.event} ilike ${term} or ${t.entityId} ilike ${term})`
            : undefined,
        );
      const [{ total }] = await tx.select({ total: count() }).from(t).where(c);
      const rows = await tx
        .select({
          id: t.id,
          event: t.event,
          entity: t.entity,
          entityId: t.entityId,
          date: t.date,
          details: t.details,
          createdAt: t.createdAt,
        })
        .from(t)
        .where(c)
        .orderBy(desc(t.createdAt), desc(t.id))
        .limit(limit)
        .offset(offset);
      return { rows, total, page, limit };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
