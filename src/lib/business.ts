import type { Entry, Meta } from "./types";
export const businessTabs = [
  "overview",
  "inventory",
  "suppliers",
  "purchases",
  "sales",
  "returns",
  "expenses",
  "customers",
  "analytics",
  "movements",
  "audit",
] as const;
export const businessPeriods = [
  "today",
  "week",
  "month",
  "last-month",
] as const;
export type BusinessPeriod = (typeof businessPeriods)[number];
export const businessPeriodNames: Record<BusinessPeriod, string> = {
  today: "Today",
  week: "Last 7 days",
  month: "Month to date",
  "last-month": "Last month",
};
export function indiaDate(offset = 0, at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const part = (k: string) => parts.find((x) => x.type === k)!.value;
  return shiftDate(`${part("year")}-${part("month")}-${part("day")}`, offset);
}
export function shiftDate(d: string, n: number) {
  const t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function businessWindow(p: BusinessPeriod, today = indiaDate()) {
  let end = today,
    start = today;
  if (p === "week") start = shiftDate(today, -6);
  if (p === "month") start = today.slice(0, 7) + "-01";
  if (p === "last-month") {
    end = shiftDate(today.slice(0, 7) + "-01", -1);
    start = end.slice(0, 7) + "-01";
  }
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  return {
    start,
    end,
    previousStart: shiftDate(start, -days),
    previousEnd: shiftDate(start, -1),
    days,
  };
}
export function rupeesToPaise(input: string) {
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(input.trim()))
    throw new Error(
      "Enter an amount in rupees with no more than two decimal places.",
    );
  const [a, b = ""] = input.trim().split(".");
  const n = Number(a) * 100 + Number(b.padEnd(2, "0"));
  if (n > 2000000000)
    throw new Error("The amount is above the supported limit of ₹2 crore.");
  return n;
}
export function safeMinor(n: number) {
  if (!Number.isSafeInteger(n))
    throw new Error("The amount is outside the supported exact-integer range.");
  return n;
}
/** Cumulative integer allocation: all partial credits together equal the original amount to the paisa. */
export function apportioned(
  total: number,
  qty: number,
  already: number,
  part: number,
) {
  if (
    ![total, qty, already, part].every(Number.isSafeInteger) ||
    total < 0 ||
    qty < 1 ||
    already < 0 ||
    part < 1 ||
    already + part > qty
  )
    throw new Error("Invalid quantity allocation.");
  return Number(
    (BigInt(total) * BigInt(already + part)) / BigInt(qty) -
      (BigInt(total) * BigInt(already)) / BigInt(qty),
  );
}
export function pct(n: number, d: number) {
  if (d <= 0) return null;
  const a = BigInt(Math.abs(safeMinor(n))),
    b = BigInt(safeMinor(d));
  return (
    (Number((a * BigInt(1000) + b / BigInt(2)) / b) * (n < 0 ? -1 : 1)) / 10
  );
}
export type Reversal = {
  id: string;
  saleId: string;
  type: "return" | "cancellation";
  recoverCost: boolean;
  quantity: number;
  amount: number;
  knownCost: number;
  unknownUnits: number;
  date: string;
  reason: string;
  title: string;
  productId: string | null;
  customerId: string | null;
};
export type SaleEvent = {
  id: string;
  saleId: string;
  date: string;
  title: string;
  type: "sale" | "return" | "cancellation";
  productId: string | null;
  customerId: string | null;
  amount: number;
  quantity: number;
  knownCost: number;
  unknownUnits: number;
};
export type Supplier = {
  id: string;
  name: string;
  email: string;
  phone: string;
  contact: string;
  notes: string;
  status: string;
};
export type Purchase = {
  id: string;
  productId: string;
  productName: string;
  supplierId: string;
  supplierName: string;
  reference: string;
  quantity: number;
  unitCost: number;
  amount: number;
  date: string;
  notes: string;
};
export type StockMovement = {
  id: string;
  productId: string;
  productName: string;
  type: string;
  change: number;
  before: number | null;
  after: number | null;
  reason: string;
  referenceId: string | null;
  date: string;
  createdAt: string;
};
export type BusinessAudit = {
  id: string;
  event: string;
  entityId: string;
  entity: string;
  date: string;
  details: Meta;
  createdAt: string;
};
export function saleEvents(
  entries: Pick<
    Entry,
    "id" | "kind" | "date" | "title" | "amount" | "quantity" | "meta"
  >[],
  reversals: Reversal[],
): SaleEvent[] {
  return [
    ...entries
      .filter((e) => e.kind === "sale")
      .map((s) => ({
        id: s.id,
        saleId: s.id,
        date: s.date,
        title: s.title,
        type: "sale" as const,
        productId: String(s.meta.productId || "") || null,
        customerId: String(s.meta.customerId || "") || null,
        amount: s.amount,
        quantity: s.quantity,
        knownCost:
          typeof s.meta.knownCostMinor === "number" ? s.meta.knownCostMinor : 0,
        unknownUnits:
          typeof s.meta.unknownCostUnits === "number"
            ? s.meta.unknownCostUnits
            : s.quantity,
      })),
    ...reversals.map((r) => ({
      id: r.id,
      saleId: r.saleId,
      date: r.date,
      title: r.title,
      type: r.type,
      productId: r.productId,
      customerId: r.customerId,
      amount: -r.amount,
      quantity: -r.quantity,
      knownCost: -r.knownCost,
      unknownUnits: -r.unknownUnits,
    })),
  ];
}
export function periodFinancials(
  events: SaleEvent[],
  expenses: { date: string; amount: number; category: string }[],
  start: string,
  end: string,
) {
  const sales = events.filter((e) => e.date >= start && e.date <= end);
  const costs = expenses.filter((e) => e.date >= start && e.date <= end);
  const missing = new Map<string, number>();
  const products = new Map<
    string,
    { id: string; name: string; units: number; amount: number }
  >();
  const categories = new Map<string, number>();
  let grossSales = 0,
    credits = 0,
    netSales = 0,
    knownCogs = 0,
    units = 0;
  for (const s of sales) {
    netSales = safeMinor(netSales + s.amount);
    knownCogs = safeMinor(knownCogs + s.knownCost);
    units += s.quantity;
    if (s.type === "sale") grossSales = safeMinor(grossSales + s.amount);
    else credits = safeMinor(credits - s.amount);
    missing.set(s.saleId, (missing.get(s.saleId) || 0) + s.unknownUnits);
    const key = s.productId || "unlinked:" + s.title;
    const p = products.get(key) || {
      id: key,
      name: s.title,
      units: 0,
      amount: 0,
    };
    p.units += s.quantity;
    p.amount = safeMinor(p.amount + s.amount);
    products.set(key, p);
  }
  const unknownUnits = [...missing.values()].reduce(
    (n, q) => n + Math.abs(q),
    0,
  );
  const incompleteSales = [...missing.values()].filter((q) => q !== 0).length;
  const expenseTotal = costs.reduce((a, e) => {
    categories.set(
      e.category,
      safeMinor((categories.get(e.category) || 0) + e.amount),
    );
    return safeMinor(a + e.amount);
  }, 0);
  const cogs = unknownUnits === 0 ? knownCogs : null;
  const grossProfit = cogs === null ? null : safeMinor(netSales - cogs);
  return {
    grossSales,
    credits,
    netSales,
    knownCogs,
    cogs,
    grossProfit,
    grossMargin: grossProfit === null ? null : pct(grossProfit, netSales),
    unknownUnits,
    incompleteSales,
    expenses: expenseTotal,
    saleCount: sales.filter((s) => s.type === "sale").length,
    creditCount: sales.filter((s) => s.type !== "sale").length,
    expenseCount: costs.length,
    units,
    topProducts: [...products.values()].sort(
      (a, b) =>
        b.units - a.units || b.amount - a.amount || a.id.localeCompare(b.id),
    ),
    expenseCategories: [...categories]
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)),
  };
}
export type BusinessTotals = ReturnType<typeof periodFinancials>;
export type BusinessReport = {
  period: BusinessPeriod;
  window: ReturnType<typeof businessWindow>;
  asOf: string;
  current: BusinessTotals;
  previous: BusinessTotals;
  inventory: {
    products: number;
    listedValue: number;
    units: number;
    low: number;
    knownValue: number;
    unknownUnits: number;
    atCost: number | null;
    lowItems: {
      id: string;
      title: string;
      quantity: number;
      threshold: number;
    }[];
  };
  customers: { buying: number; repeat: number; rate: number | null };
  purchases: { count: number; amount: number };
};
