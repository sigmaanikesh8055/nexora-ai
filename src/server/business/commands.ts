import "server-only";
import { randomUUID, createHash } from "node:crypto";
import { and, eq, asc, desc, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { AppError } from "@/server/security";
import { commandSchema } from "./contracts";
import { indiaDate, apportioned, safeMinor } from "@/lib/business";
import type { Meta } from "@/lib/types";
export type BusinessTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Product = typeof s.products.$inferSelect;
const found = <T>(row: T | undefined, label: string): T => {
  if (!row) throw new AppError(`${label} not found in this workspace.`, 404);
  return row;
};
const moneyProduct = (qty: number, price: number) => {
  const n = safeMinor(qty * price);
  if (n > 2000000000)
    throw new AppError("A document line cannot exceed ₹2 crore.");
  return n;
};
async function getProduct(
  tx: BusinessTx,
  owner: string,
  id: string,
  archived = false,
) {
  const [p] = await tx
    .select()
    .from(s.products)
    .where(and(eq(s.products.id, id), eq(s.products.userId, owner)))
    .limit(1)
    .for("update");
  found(p, "Product");
  if (!archived && p.status === "Archived")
    throw new AppError("This product is archived.", 409);
  return p;
}
async function lotsFor(
  tx: BusinessTx,
  owner: string,
  p: Product,
  date: string,
) {
  // Backdated stock postings would require re-costing later sales. Refuse rather than rewrite their COGS.
  const [last] = await tx
    .select({
      date: sql<string>`max(coalesce(${s.inventoryLog.businessDate},to_char(${s.inventoryLog.createdAt} at time zone 'Asia/Kolkata','YYYY-MM-DD')))`,
    })
    .from(s.inventoryLog)
    .where(
      and(eq(s.inventoryLog.userId, owner), eq(s.inventoryLog.productId, p.id)),
    );
  if (last.date && date < last.date)
    throw new AppError(
      `The last stock posting was ${last.date}. Use that date or later; posted FIFO costs cannot be rewritten.`,
      409,
    );
  let rows = await tx
    .select()
    .from(s.costLots)
    .where(
      and(
        eq(s.costLots.userId, owner),
        eq(s.costLots.productId, p.id),
        gt(s.costLots.remaining, 0),
      ),
    )
    .orderBy(
      asc(s.costLots.date),
      asc(s.costLots.createdAt),
      asc(s.costLots.id),
    )
    .for("update");
  const covered = rows.reduce((a, l) => a + l.remaining, 0);
  if (covered > p.quantity)
    throw new AppError(
      "Stock and cost layers do not reconcile. Review movements before posting.",
      409,
    );
  if (covered < p.quantity) {
    const gap = p.quantity - covered;
    const [lot] = await tx
      .insert(s.costLots)
      .values({
        id: randomUUID(),
        userId: owner,
        productId: p.id,
        source: "Legacy opening balance",
        sourceId: p.id,
        quantity: gap,
        remaining: gap,
        unitCost: null,
        date: p.date <= date ? p.date : date,
      })
      .returning();
    rows = [lot, ...rows];
  }
  return rows;
}
async function move(
  tx: BusinessTx,
  owner: string,
  p: Product,
  delta: number,
  date: string,
  type: string,
  ref: string,
  reason: string,
) {
  const next = p.quantity + delta;
  if (!Number.isSafeInteger(next) || next < 0 || next > 1000000)
    throw new AppError("Insufficient stock or stock capacity exceeded.", 409);
  const [changed] = await tx
    .update(s.products)
    .set({
      quantity: next,
      ...(p.status === "Archived" && delta > 0 ? { status: "Active" } : {}),
    })
    .where(
      and(
        eq(s.products.id, p.id),
        eq(s.products.userId, owner),
        eq(s.products.quantity, p.quantity),
      ),
    )
    .returning({ id: s.products.id });
  if (!changed)
    throw new AppError(
      "Stock changed. Refresh inventory and review again.",
      409,
    );
  await tx.insert(s.inventoryLog).values({
    id: randomUUID(),
    userId: owner,
    productId: p.id,
    productName: p.title,
    change: delta,
    beforeQty: p.quantity,
    afterQty: next,
    movementType: type,
    referenceId: ref,
    businessDate: date,
    reason,
  });
}
async function addLot(
  tx: BusinessTx,
  owner: string,
  productId: string,
  source: string,
  sourceId: string,
  quantity: number,
  unitCost: number | null,
  date: string,
) {
  if (quantity > 0)
    await tx.insert(s.costLots).values({
      id: randomUUID(),
      userId: owner,
      productId,
      source,
      sourceId,
      quantity,
      remaining: quantity,
      unitCost,
      date,
    });
}
async function consume(
  tx: BusinessTx,
  owner: string,
  p: Product,
  quantity: number,
  date: string,
) {
  if (p.quantity < quantity)
    throw new AppError("This product has insufficient stock.", 409);
  const rows = await lotsFor(tx, owner, p, date);
  let left = quantity,
    knownCost = 0,
    unknownUnits = 0;
  const portions: {
    lotId: string;
    quantity: number;
    unitCost: number | null;
    position: number;
  }[] = [];
  for (const l of rows) {
    if (!left) break;
    if (l.date > date)
      throw new AppError("Stock is not available on the selected date.", 409);
    const take = Math.min(l.remaining, left);
    await tx
      .update(s.costLots)
      .set({ remaining: l.remaining - take })
      .where(and(eq(s.costLots.id, l.id), eq(s.costLots.userId, owner)));
    portions.push({
      lotId: l.id,
      quantity: take,
      unitCost: l.unitCost,
      position: portions.length,
    });
    if (l.unitCost === null) unknownUnits += take;
    else knownCost = safeMinor(knownCost + l.unitCost * take);
    left -= take;
  }
  if (left)
    throw new AppError("Not enough reconciled stock for this posting.", 409);
  return { knownCost, unknownUnits, portions };
}
export async function executeBusiness(
  owner: string,
  key: unknown,
  raw: unknown,
) {
  if (!z.string().uuid().safeParse(key).success)
    throw new AppError(
      "A stable transaction key is required. Reload the form before posting.",
      428,
    );
  const requestId = key as string;
  const cmd = commandSchema.parse(raw);
  const digest = createHash("sha256").update(JSON.stringify(cmd)).digest("hex");
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${owner}),hashtext('nexora-business-posting'))`,
    );
    const [receipt] = await tx
      .select()
      .from(s.businessCommands)
      .where(
        and(
          eq(s.businessCommands.userId, owner),
          eq(s.businessCommands.id, requestId),
        ),
      )
      .limit(1);
    if (receipt) {
      if (receipt.digest !== digest)
        throw new AppError(
          "This transaction key was already used for a different instruction. Review the saved record.",
          409,
        );
      return { ok: true, id: receipt.entityId, replayed: true };
    }
    let id = randomUUID() as string;
    let entity = cmd.type.split(".")[0],
      date = "date" in cmd ? cmd.date : indiaDate();
    let details: Meta = {};
    let event: string = cmd.type;
    switch (cmd.type) {
      case "product.save": {
        if (cmd.id) {
          const p = await getProduct(tx, owner, cmd.id);
          if (cmd.quantity !== p.quantity)
            throw new AppError(
              "Stock changed or differs from the saved balance. Use Adjust stock, not a product edit.",
              409,
            );
          id = p.id;
          await tx
            .update(s.products)
            .set({
              title: cmd.title,
              body: cmd.body,
              category: cmd.category,
              amount: cmd.price,
              meta: { ...p.meta, threshold: cmd.threshold },
            })
            .where(and(eq(s.products.id, id), eq(s.products.userId, owner)));
          details = {
            oldName: p.title,
            name: cmd.title,
            oldPrice: p.amount,
            price: cmd.price,
            previousThreshold: Number(p.meta.threshold ?? 5),
            threshold: cmd.threshold,
            category: cmd.category,
          };
          event = "product.updated";
        } else {
          const [p] = await tx
            .insert(s.products)
            .values({
              id,
              userId: owner,
              title: cmd.title,
              body: cmd.body,
              category: cmd.category,
              amount: cmd.price,
              quantity: 0,
              date,
              status: "Active",
              meta: { threshold: cmd.threshold },
            })
            .returning();
          await addLot(
            tx,
            owner,
            id,
            "Opening balance",
            id,
            cmd.quantity,
            cmd.openingUnitCost,
            date,
          );
          if (cmd.quantity)
            await move(
              tx,
              owner,
              p,
              cmd.quantity,
              date,
              "Opening balance",
              id,
              "Opening quantity entered by owner",
            );
          details = {
            name: cmd.title,
            openingQuantity: cmd.quantity,
            unitCostKnown: cmd.openingUnitCost !== null,
            price: cmd.price,
            ...(cmd.openingUnitCost !== null
              ? { openingUnitCost: cmd.openingUnitCost }
              : {}),
          };
          event = "product.created";
        }
        break;
      }
      case "customer.save": {
        const fields = {
          title: cmd.title,
          category: cmd.category,
          body: cmd.body,
          meta: { email: cmd.email, phone: cmd.phone },
        };
        if (cmd.id) {
          const [r] = await tx
            .update(s.customers)
            .set(fields)
            .where(
              and(
                eq(s.customers.id, cmd.id),
                eq(s.customers.userId, owner),
                sql`${s.customers.status}<>'Archived'`,
              ),
            )
            .returning({ id: s.customers.id });
          id = found(r, "Customer").id;
        } else
          await tx
            .insert(s.customers)
            .values({ ...fields, id, userId: owner, date, status: "Active" });
        event = cmd.id ? "customer.updated" : "customer.created";
        details = { segment: cmd.category };
        break;
      }
      case "supplier.save": {
        const fields = {
          name: cmd.name,
          email: cmd.email,
          phone: cmd.phone,
          notes: cmd.notes,
          contact: cmd.contact,
        };
        if (cmd.id) {
          const [r] = await tx
            .update(s.suppliers)
            .set(fields)
            .where(
              and(
                eq(s.suppliers.id, cmd.id),
                eq(s.suppliers.userId, owner),
                eq(s.suppliers.status, "Active"),
              ),
            )
            .returning({ id: s.suppliers.id });
          id = found(r, "Supplier").id;
        } else
          await tx.insert(s.suppliers).values({ ...fields, id, userId: owner });
        event = cmd.id ? "supplier.updated" : "supplier.created";
        break;
      }
      case "purchase.receive": {
        const p = await getProduct(tx, owner, cmd.productId);
        const [vendor] = await tx
          .select()
          .from(s.suppliers)
          .where(
            and(
              eq(s.suppliers.id, cmd.supplierId),
              eq(s.suppliers.userId, owner),
              eq(s.suppliers.status, "Active"),
            ),
          );
        found(vendor, "Supplier");
        await lotsFor(tx, owner, p, date);
        const total = moneyProduct(cmd.quantity, cmd.unitCost);
        const norm = cmd.reference
          .normalize("NFKC")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
        const result = await tx
          .insert(s.purchases)
          .values({
            id,
            userId: owner,
            productId: p.id,
            productName: p.title,
            supplierId: vendor.id,
            supplierName: vendor.name,
            quantity: cmd.quantity,
            unitCost: cmd.unitCost,
            amount: total,
            reference: cmd.reference,
            referenceKey: norm,
            date,
            notes: cmd.notes,
          })
          .onConflictDoNothing()
          .returning({ id: s.purchases.id });
        if (!result.length)
          throw new AppError(
            "This supplier reference already has a receipt for this product.",
            409,
          );
        await addLot(
          tx,
          owner,
          p.id,
          "Purchase",
          id,
          cmd.quantity,
          cmd.unitCost,
          date,
        );
        await move(
          tx,
          owner,
          p,
          cmd.quantity,
          date,
          "Purchase",
          id,
          `Received against ${cmd.reference}`,
        );
        details = {
          productId: p.id,
          supplierId: vendor.id,
          reference: cmd.reference,
          quantity: cmd.quantity,
          unitCost: cmd.unitCost,
          amount: total,
        };
        break;
      }
      case "stock.count": {
        const p = await getProduct(tx, owner, cmd.productId);
        if (p.quantity !== cmd.expectedQuantity)
          throw new AppError(
            "Stock changed after the count form opened. Refresh and recount.",
            409,
          );
        const delta = cmd.newQuantity - p.quantity;
        if (!delta)
          throw new AppError(
            "The count has not changed. No movement is required.",
          );
        if (delta > 0) {
          await lotsFor(tx, owner, p, date);
          await addLot(
            tx,
            owner,
            p.id,
            "Count adjustment",
            id,
            delta,
            cmd.unitCost,
            date,
          );
        } else {
          const used = await consume(tx, owner, p, -delta, date);
          details = {
            removedKnownCost: used.knownCost,
            removedUncostedUnits: used.unknownUnits,
          };
        }
        await move(
          tx,
          owner,
          p,
          delta,
          date,
          "Count adjustment",
          id,
          cmd.reason,
        );
        details = {
          ...details,
          productId: p.id,
          before: p.quantity,
          after: cmd.newQuantity,
          reason: cmd.reason,
        };
        break;
      }
      case "sale.record": {
        let title = cmd.title,
          amount = cmd.amount;
        let customerName = "";
        if (cmd.customerId) {
          const [c] = await tx
            .select({ title: s.customers.title })
            .from(s.customers)
            .where(
              and(
                eq(s.customers.id, cmd.customerId),
                eq(s.customers.userId, owner),
                sql`${s.customers.status}<>'Archived'`,
              ),
            );
          customerName = found(c, "Customer").title;
        }
        let knownCost = cmd.directCost ?? 0,
          unknownUnits = cmd.directCost === null ? cmd.quantity : 0;
        let portions: Awaited<ReturnType<typeof consume>>["portions"] = [];
        const meta: Meta = {
          customerId: cmd.customerId || "",
          customer: customerName,
          productId: cmd.productId || "",
          fulfillment: "Recorded",
        };
        if (cmd.productId) {
          const p = await getProduct(tx, owner, cmd.productId);
          if (
            cmd.expectedUnitPrice !== undefined &&
            cmd.expectedUnitPrice !== p.amount
          )
            throw new AppError(
              "The product price changed since this form was opened. Refresh and confirm the current price.",
              409,
            );
          title = p.title;
          amount = moneyProduct(cmd.quantity, p.amount);
          const c = await consume(tx, owner, p, cmd.quantity, date);
          knownCost = c.knownCost;
          unknownUnits = c.unknownUnits;
          portions = c.portions;
          meta.unitPrice = p.amount;
          await move(
            tx,
            owner,
            p,
            -cmd.quantity,
            date,
            "Sale",
            id,
            "Units issued against a recorded sale",
          );
        }
        if (amount <= 0)
          throw new AppError("Sale amount must be greater than zero.");
        await tx.insert(s.sales).values({
          id,
          userId: owner,
          title,
          amount,
          quantity: cmd.quantity,
          date,
          category: cmd.category,
          status: "Paid",
          meta,
        });
        await tx.insert(s.saleCosts).values({
          saleId: id,
          userId: owner,
          productId: cmd.productId,
          customerId: cmd.customerId,
          knownCost,
          unknownUnits,
        });
        if (portions.length)
          await tx.insert(s.allocations).values(
            portions.map((v) => ({
              ...v,
              id: randomUUID(),
              saleId: id,
              userId: owner,
            })),
          );
        details = {
          productId: cmd.productId || "",
          customerId: cmd.customerId || "",
          quantity: cmd.quantity,
          amount,
          knownCost,
          unknownUnits,
        };
        break;
      }
      case "sale.reverse": {
        entity = "credit";
        if (cmd.kind === "cancellation" && !cmd.recoverCost)
          throw new AppError(
            "For an unrecovered cost or non-restockable item, use a sales return.",
          );
        const [sale] = await tx
          .select()
          .from(s.sales)
          .where(and(eq(s.sales.id, cmd.saleId), eq(s.sales.userId, owner)))
          .for("update");
        found(sale, "Sale");
        if (date < sale.date)
          throw new AppError("A credit cannot precede its original sale.");
        const old = await tx
          .select()
          .from(s.saleCredits)
          .where(
            and(
              eq(s.saleCredits.userId, owner),
              eq(s.saleCredits.saleId, sale.id),
            ),
          );
        const already = old.reduce((n, r) => n + r.quantity, 0);
        if (old.some((r) => r.date > date))
          throw new AppError(
            "A credit cannot be dated before a later credit on this sale.",
            409,
          );
        if (cmd.quantity > sale.quantity - already)
          throw new AppError(
            "The requested units exceed the remaining returnable quantity.",
            409,
          );
        if (
          cmd.kind === "cancellation" &&
          (already ||
            cmd.quantity !== sale.quantity ||
            sale.meta.fulfillment === "Fulfilled")
        )
          throw new AppError(
            "Cancellation requires the entire unfulfilled sale. Record a return for fulfilled or partially returned sales.",
            409,
          );
        const [snap] = await tx
          .select()
          .from(s.saleCosts)
          .where(
            and(eq(s.saleCosts.saleId, sale.id), eq(s.saleCosts.userId, owner)),
          );
        const pid =
          snap?.productId || String(sale.meta.productId || "") || null;
        const cid =
          snap?.customerId || String(sale.meta.customerId || "") || null;
        const amount = apportioned(
          sale.amount,
          sale.quantity,
          already,
          cmd.quantity,
        );
        let knownCost = 0,
          unknownUnits = 0;
        if (pid) {
          const p = await getProduct(tx, owner, pid, true);
          await lotsFor(tx, owner, p, date);
          let left = cmd.quantity;
          const parts = await tx
            .select()
            .from(s.allocations)
            .where(
              and(
                eq(s.allocations.saleId, sale.id),
                eq(s.allocations.userId, owner),
              ),
            )
            .orderBy(desc(s.allocations.position))
            .for("update");
          for (const part of parts) {
            if (!left) break;
            const n = Math.min(left, part.quantity - part.returned);
            if (n === 0) continue;
            if (cmd.recoverCost)
              await addLot(
                tx,
                owner,
                p.id,
                "Sales credit",
                id,
                n,
                part.unitCost,
                date,
              );
            await tx
              .update(s.allocations)
              .set({ returned: part.returned + n })
              .where(
                and(
                  eq(s.allocations.id, part.id),
                  eq(s.allocations.userId, owner),
                ),
              );
            if (part.unitCost === null) unknownUnits += n;
            else knownCost = safeMinor(knownCost + part.unitCost * n);
            left -= n;
          }
          if (left) {
            if (snap)
              throw new AppError(
                "Recorded FIFO allocations do not reconcile. Nothing was returned.",
                409,
              );
            if (cmd.recoverCost)
              await addLot(
                tx,
                owner,
                p.id,
                "Legacy sales credit",
                id,
                left,
                null,
                date,
              );
            unknownUnits += left;
          }
          if (cmd.recoverCost)
            await move(
              tx,
              owner,
              p,
              cmd.quantity,
              date,
              cmd.kind === "return" ? "Sales return" : "Cancellation",
              id,
              cmd.reason,
            );
        } else if (snap && snap.unknownUnits === 0)
          knownCost = apportioned(
            snap.knownCost,
            sale.quantity,
            already,
            cmd.quantity,
          );
        else unknownUnits = cmd.quantity;
        // An unrecovered item is not a new asset. Its original cost remains recognized.
        if (!cmd.recoverCost) {
          knownCost = 0;
          unknownUnits = 0;
        }
        await tx.insert(s.saleCredits).values({
          id,
          userId: owner,
          saleId: sale.id,
          productId: pid,
          customerId: cid,
          title: sale.title,
          type: cmd.kind,
          recoverCost: cmd.recoverCost,
          quantity: cmd.quantity,
          amount,
          knownCost,
          unknownUnits,
          date,
          reason: cmd.reason,
        });
        const status =
          cmd.kind === "cancellation"
            ? "Cancelled"
            : already + cmd.quantity === sale.quantity
              ? "Returned"
              : "Partially returned";
        await tx
          .update(s.sales)
          .set({ status })
          .where(and(eq(s.sales.id, sale.id), eq(s.sales.userId, owner)));
        details = {
          saleId: sale.id,
          quantity: cmd.quantity,
          amount,
          knownCost,
          unknownUnits,
          status,
          recoverCost: cmd.recoverCost,
          reason: cmd.reason,
        };
        event = cmd.kind === "return" ? "sale.returned" : "sale.cancelled";
        break;
      }
      case "expense.save": {
        const fields = {
          title: cmd.title,
          amount: cmd.amount,
          date,
          category: cmd.category,
          body: cmd.body,
          status: "Recorded",
        };
        if (cmd.id) {
          const [old] = await tx
            .select()
            .from(s.expenses)
            .where(
              and(
                eq(s.expenses.id, cmd.id),
                eq(s.expenses.userId, owner),
                sql`${s.expenses.status}<>'Archived'`,
              ),
            );
          found(old, "Expense");
          id = old.id;
          details = {
            previousAmount: old.amount,
            previousCategory: old.category,
            previousDate: old.date,
            previousTitle: old.title,
          };
          await tx
            .update(s.expenses)
            .set(fields)
            .where(and(eq(s.expenses.userId, owner), eq(s.expenses.id, id)));
        } else
          await tx.insert(s.expenses).values({ ...fields, id, userId: owner });
        details = {
          ...details,
          title: cmd.title,
          amount: cmd.amount,
          category: cmd.category,
        };
        event = cmd.id ? "expense.updated" : "expense.created";
        break;
      }
      case "record.archive": {
        const table =
          cmd.entity === "supplier" ? s.suppliers : s.tables[cmd.entity];
        const [old] = await tx
          .select()
          .from(table)
          .where(and(eq(table.id, cmd.id), eq(table.userId, owner)))
          .for("update");
        found(old, "Record");
        if (old.status === "Archived")
          throw new AppError("Record already archived.", 409);
        if (cmd.entity === "product" && "quantity" in old && old.quantity > 0)
          throw new AppError(
            "Stock must be zero before archiving. Record and explain a stock adjustment first.",
            409,
          );
        await tx
          .update(table)
          .set({ status: "Archived" })
          .where(and(eq(table.id, cmd.id), eq(table.userId, owner)));
        id = cmd.id;
        entity = cmd.entity;
        event = cmd.entity + ".archived";
        details = {
          reason: cmd.reason,
          previousStatus: old.status,
          ...("amount" in old ? { previousAmount: old.amount } : {}),
        };
        break;
      }
      case "order.status": {
        const [sale] = await tx
          .select()
          .from(s.sales)
          .where(and(eq(s.sales.id, cmd.saleId), eq(s.sales.userId, owner)));
        found(sale, "Sale");
        if (sale.status !== "Paid")
          throw new AppError(
            "Fulfillment cannot be changed on a credited sale.",
            409,
          );
        id = sale.id;
        entity = "sale";
        await tx
          .update(s.sales)
          .set({ meta: { ...sale.meta, fulfillment: cmd.status } })
          .where(and(eq(s.sales.id, id), eq(s.sales.userId, owner)));
        details = {
          from: String(sale.meta.fulfillment || "Recorded"),
          to: cmd.status,
        };
        break;
      }
    }
    await tx.insert(s.businessCommands).values({
      id: requestId,
      userId: owner,
      digest,
      event,
      entity,
      entityId: id,
      date,
      details,
    });
    return { ok: true, id, replayed: false };
  });
}
