"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Plus,
  Package,
  PackageCheck,
  Truck,
  Boxes,
  Receipt,
  Undo2,
  History,
  ChartNoAxesCombined,
  IndianRupee,
  Wallet,
  TrendingUp,
  Users,
  Download,
  NotebookPen,
  ShieldCheck,
  Search,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Archive,
  Layers3,
  CalendarDays,
  ScanLine,
} from "lucide-react";
import { useWork } from "./provider";
import { Empty, Status, Busy } from "./ui";
import { useEditor } from "./editor";
import { BusinessChart } from "./chart";
import { money } from "@/lib/types";
import {
  businessPeriods,
  businessPeriodNames,
  type BusinessReport,
  type BusinessPeriod,
  type Supplier,
  type Purchase,
  type StockMovement,
  type BusinessAudit,
  type Reversal,
} from "@/lib/business";
import { SupplierForm, PurchaseForm, ArchiveForm } from "./business-forms";
const nav = [
  { id: "overview", name: "Overview", icon: Layers3 },
  { id: "inventory", name: "Inventory", icon: Boxes },
  { id: "sales", name: "Sales", icon: Receipt },
  { id: "expenses", name: "Expenses", icon: Wallet },
  { id: "customers", name: "Customers", icon: Users },
  { id: "analytics", name: "Analytics", icon: ChartNoAxesCombined },
  { id: "audit", name: "Audit trail", icon: ShieldCheck },
];
const inventoryTabs = [
  ["inventory", "Products"],
  ["suppliers", "Suppliers"],
  ["purchases", "Purchase receipts"],
  ["movements", "Stock movements"],
];
export function BusinessTabs({ tab }: { tab: string }) {
  const current = inventoryTabs.some((t) => t[0] === tab)
    ? "inventory"
    : tab === "returns"
      ? "sales"
      : tab;
  return (
    <>
      <nav
        className="product-tabs business-main-tabs"
        aria-label="Business navigation"
      >
        {nav.map((n) => (
          <Link
            key={n.id}
            className={current === n.id ? "active" : ""}
            aria-current={current === n.id ? "page" : undefined}
            href={"/business" + (n.id === "overview" ? "" : "/" + n.id)}
          >
            <n.icon size={14} />
            {n.name}
          </Link>
        ))}
      </nav>
      {(current === "inventory" || current === "sales") && (
        <div className="business-subnav">
          {(current === "inventory"
            ? inventoryTabs
            : [
                ["sales", "Sales history"],
                ["returns", "Returns & cancellations"],
              ]
          ).map(([id, label]) => (
            <Link
              href={"/business/" + id}
              key={id}
              className={tab === id ? "selected" : ""}
              aria-current={tab === id ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
function useBook<T>(url: string) {
  const { data } = useWork();
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ url: string; data: T } | null>(null);
  const [error, setError] = useState<{ url: string; message: string } | null>(
    null,
  );
  useEffect(() => {
    const c = new AbortController();
    fetch(url, { signal: c.signal, cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok)
          throw new Error(j.error || "Could not load business records.");
        if (!c.signal.aborted) {
          setResult({ url, data: j });
          setError(null);
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError({ url, message: e.message });
      });
    return () => c.abort();
  }, [url, data, version]);
  return {
    result: result?.url === url ? result.data : null,
    error: error?.url === url ? error.message : "",
    retry: () => {
      setError(null);
      setVersion((v) => v + 1);
    },
  };
}
function LoadState({ err, retry }: { err: string; retry: () => void }) {
  return err ? (
    <div className="business-notice error" role="alert">
      <p>{err}</p>
      <button className="button secondary small" onClick={retry}>
        Retry
      </button>
    </div>
  ) : (
    <div className="loading-panel" role="status">
      <Busy label="Loading saved records…" />
    </div>
  );
}
export function PurchaseLauncher({
  initialProduct,
}: {
  initialProduct?: string;
}) {
  const { data, open } = useWork();
  const edit = useEditor();
  const suppliers = useBook<{ rows: Supplier[]; total: number }>(
    "/api/business?view=suppliers",
  );
  if (!data.entries.some((e) => e.kind === "product"))
    return (
      <Empty
        icon={Package}
        title="Create a product first"
        description="A received purchase must be linked to a product in your inventory."
      >
        <button className="button primary" onClick={() => edit("product")}>
          Add product
          <Plus size={13} />
        </button>
      </Empty>
    );
  if (!suppliers.result || suppliers.error)
    return <LoadState err={suppliers.error} retry={suppliers.retry} />;
  if (!suppliers.result.total)
    return (
      <Empty
        icon={Truck}
        title="Add your first supplier"
        description="A purchase receipt needs a supplier and bill reference so its cost can be traced."
      >
        <button
          className="button primary"
          onClick={() => open("New supplier", <SupplierForm />)}
        >
          Add supplier
          <Plus size={13} />
        </button>
      </Empty>
    );
  return (
    <PurchaseForm
      suppliers={suppliers.result.rows}
      initialProduct={initialProduct}
    />
  );
}
function MetricTile({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  icon: typeof Package;
  tone: string;
}) {
  return (
    <div className="metric-card book-metric">
      <div>
        <span>{label}</span>
        <span className={"panel-icon " + tone}>
          <Icon size={16} />
        </span>
      </div>
      <strong>{value}</strong>
      <small>{sub}</small>
    </div>
  );
}
function reportText(r: BusinessReport) {
  const c = r.current,
    known = (v: number | null) =>
      v === null ? "Unavailable — missing cost basis" : money(v);
  return `NEXORA BUSINESS / PERFORMANCE REPORT\n${r.window.start} to ${r.window.end} · Asia/Kolkata · INR\nGenerated ${r.asOf}\n\nSales before credits: ${money(c.grossSales)}\nReturns & cancellations: ${money(c.credits)}\nNet sales: ${money(c.netSales)}\nNet cost of goods sold: ${known(c.cogs)}\nGross profit: ${known(c.grossProfit)}\nGross margin: ${c.grossMargin === null ? "Not available" : c.grossMargin.toFixed(1) + "%"}\nOperating expenses: ${money(c.expenses)}\nPurchases received: ${money(r.purchases.amount)} (stock acquisition, not a second expense)\n\nInventory at FIFO cost: ${known(r.inventory.atCost)}\nCurrent units: ${r.inventory.units}; low-stock products: ${r.inventory.low}\nUnits missing cost in period: ${c.unknownUnits}\n\nRetained identified customers: ${r.customers.buying}\nRepeat purchasing customers: ${r.customers.repeat}\n\nProduct performance (net units)\n${c.topProducts.map((x) => `${x.name}: ${x.units} units · ${money(x.amount)}`).join("\n") || "No sales in the period."}\n\nExpense categories\n${c.expenseCategories.map((x) => `${x.name}: ${money(x.amount)}`).join("\n") || "No recorded operating expenses."}\n\nGross profit = sales less credits less original cost of units sold (net of returns). Gross margin = gross profit ÷ positive net sales × 100. Expenses are shown separately. Unpriced sales prevent a complete gross profit calculation.\nSource: your sales, credits, receipts, FIFO allocations, and expense ledger. No bank settlement or tax filing is implied.`;
}
export function BusinessOverview({ detailed = false }: { detailed?: boolean }) {
  const { data, open } = useWork();
  const edit = useEditor();
  const [period, setPeriod] = useState<BusinessPeriod>("month");
  const book = useBook<BusinessReport>(
    "/api/business?view=performance&period=" + period,
  );
  const r = book.result;
  const download = () => {
    if (!r) return;
    const url = URL.createObjectURL(
      new Blob([reportText(r)], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download =
      "nexora-business-" + r.window.start + "-" + r.window.end + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="business-overview">
      <div className="book-section-top">
        <div>
          <span className="eyebrow">
            {detailed ? "MANAGEMENT REPORT" : "BUSINESS SNAPSHOT"}
          </span>
          <h2>{detailed ? "Performance analytics" : "Operating overview"}</h2>
        </div>
        <div className="book-period">
          <CalendarDays size={14} />
          <select
            aria-label="Business reporting period"
            value={period}
            onChange={(e) => setPeriod(e.target.value as BusinessPeriod)}
          >
            {businessPeriods.map((p) => (
              <option value={p} key={p}>
                {businessPeriodNames[p]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {!r || book.error ? (
        <LoadState err={book.error} retry={book.retry} />
      ) : (
        <>
          <div className="metrics-grid book-metrics">
            <MetricTile
              label="Net sales"
              value={money(r.current.netSales)}
              sub={`${r.current.saleCount} sales · ${r.current.creditCount} credits`}
              icon={TrendingUp}
              tone="green"
            />
            <MetricTile
              label="Gross profit"
              value={
                r.current.grossProfit === null
                  ? "Unavailable"
                  : money(r.current.grossProfit)
              }
              sub={
                r.current.grossProfit === null
                  ? `${r.current.unknownUnits} units without cost basis`
                  : "Net sales less recorded COGS"
              }
              icon={IndianRupee}
              tone="purple"
            />
            <MetricTile
              label="Gross margin"
              value={
                r.current.grossMargin === null
                  ? "—"
                  : r.current.grossMargin.toFixed(1) + "%"
              }
              sub={
                r.current.netSales <= 0
                  ? "Requires positive net sales"
                  : "Gross profit ÷ net sales"
              }
              icon={ChartNoAxesCombined}
              tone="blue"
            />
            <MetricTile
              label="Operating expenses"
              value={money(r.current.expenses)}
              sub={`${r.current.expenseCount} expense records`}
              icon={Wallet}
              tone="amber"
            />
          </div>
          <div className="book-period-caption">
            <span className="tiny-dot green" />
            {r.window.start} — {r.window.end} · Indian Standard Time{" "}
            <span>Source: your ledger</span>
          </div>
          {r.current.grossProfit === null && (
            <div className="business-notice">
              <ShieldCheck size={16} />
              <p>
                <strong>Cost coverage is incomplete.</strong>{" "}
                {r.current.incompleteSales} sale
                {r.current.incompleteSales !== 1 ? "s have" : " has"} units
                without documented cost. Gross profit and margin are withheld;
                unknown cost is never assumed to be zero.
              </p>
            </div>
          )}
          <div className="two-column book-panels">
            {detailed ? (
              <section className="panel performance-bridge">
                <div className="panel-heading">
                  <h2>
                    <span className="panel-icon green">
                      <ChartNoAxesCombined size={16} />
                    </span>
                    Sales & cost bridge
                  </h2>
                  <Status tone="green">INR</Status>
                </div>
                {r.current.saleCount + r.current.creditCount === 0 ? (
                  <Empty
                    icon={Receipt}
                    title="Your ledger starts here"
                    description="Record a sale to compare revenue, direct costs, and gross profit."
                  >
                    <button
                      className="button secondary small"
                      onClick={() => edit("sale")}
                    >
                      <Plus size={13} />
                      Record first sale
                    </button>
                  </Empty>
                ) : (
                  <div className="bridge-list">
                    {[
                      ["Gross sales", r.current.grossSales, "green"],
                      ["Sales credits", r.current.credits, "amber"],
                      ["Net sales", r.current.netSales, "green"],
                      ["Cost of goods sold", r.current.cogs, "blue"],
                      ["Gross profit", r.current.grossProfit, "purple"],
                    ].map(([label, value, tone]) => (
                      <div className="bridge-row" key={String(label)}>
                        <div>
                          <span>{label}</span>
                          <strong>
                            {typeof value === "number"
                              ? money(value)
                              : "Cost unavailable"}
                          </strong>
                        </div>
                        <div className="bridge-track">
                          <i
                            className={String(tone)}
                            style={{
                              width:
                                typeof value === "number"
                                  ? Math.min(
                                      100,
                                      (Math.abs(value) /
                                        Math.max(
                                          r.current.grossSales,
                                          r.current.credits,
                                          r.current.cogs ?? 0,
                                          Math.abs(r.current.grossProfit ?? 0),
                                          1,
                                        )) *
                                        100,
                                    ) + "%"
                                  : "0%",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="book-panel-foot">
                  Operating expenses are not deducted in gross profit.
                </div>
              </section>
            ) : (
              <BusinessChart title="Sales & expenses" />
            )}
            <section className="panel">
              <div className="panel-heading">
                <h2>
                  <span className="panel-icon amber">
                    <Package size={16} />
                  </span>
                  Stock attention
                </h2>
                <Link className="text-link" href="/business/inventory">
                  Inventory
                  <ArrowUpRight size={12} />
                </Link>
              </div>
              {r.inventory.lowItems.length ? (
                <div className="stock-attention-list">
                  {r.inventory.lowItems.map((v) => (
                    <button
                      className="stock-row"
                      key={v.id}
                      onClick={() =>
                        open(
                          "Receive stock",
                          <PurchaseLauncher initialProduct={v.id} />,
                        )
                      }
                    >
                      <div>
                        <strong>{v.title}</strong>
                        <small>Reorder point: {v.threshold} units</small>
                      </div>
                      <Status tone="amber">{v.quantity} left</Status>
                    </button>
                  ))}
                </div>
              ) : (
                <Empty
                  icon={Boxes}
                  title={
                    r.inventory.products
                      ? "Stock above reorder points"
                      : "No products yet"
                  }
                  description={
                    r.inventory.products
                      ? "No active products are at or below their saved threshold."
                      : "Add your products and opening quantities to monitor stock."
                  }
                >
                  {!r.inventory.products && (
                    <button
                      className="button secondary small"
                      onClick={() => edit("product")}
                    >
                      Add product
                      <Plus size={13} />
                    </button>
                  )}
                </Empty>
              )}
              <div className="book-panel-foot">
                <span>{r.inventory.products} active products</span>
                <span>{r.inventory.units} units on hand</span>
              </div>
            </section>
          </div>
          <section className="panel business-signals">
            <div className="panel-heading">
              <h2>
                <span className="panel-icon green">
                  <ScanLine size={16} />
                </span>
                Business signals
              </h2>
              <Status tone="green">Ledger-based</Status>
            </div>
            <div className="signal-readings">
              <p>
                <TrendingUp size={15} />
                <span>
                  {r.current.saleCount +
                    r.current.creditCount +
                    r.previous.saleCount +
                    r.previous.creditCount ===
                  0
                    ? "Record transactions to compare sales across periods."
                    : r.current.netSales === r.previous.netSales
                      ? `Net sales were unchanged compared with the preceding ${r.window.days}-day period.`
                      : `Net sales ${r.current.netSales > r.previous.netSales ? "increased" : "decreased"} by ${money(Math.abs(r.current.netSales - r.previous.netSales))} versus the preceding ${r.window.days}-day period.`}
                </span>
              </p>
              <p>
                <PackageCheck size={15} />
                <span>
                  {r.inventory.low
                    ? `${r.inventory.low} products are at or below their reorder point. Review supplier availability before placing an order.`
                    : r.inventory.products
                      ? "Current stock meets your saved reorder thresholds."
                      : "Inventory signals appear once you add stock records."}
                </span>
              </p>
            </div>
            <Link className="text-link" href="/assistant?scope=business">
              <ScanLine size={13} />
              {data.liveAI
                ? "Explain these figures with Intelligence"
                : "Inspect sources in Intelligence"}
              <ArrowRight size={12} />
            </Link>
          </section>
          {detailed ? (
            <>
              <div className="two-column book-panels">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>
                      <Receipt size={16} className="text-green" />
                      Best-selling items
                    </h2>
                    <small className="muted">Net units</small>
                  </div>
                  {r.current.topProducts.length ? (
                    r.current.topProducts.slice(0, 12).map((p, i) => (
                      <div className="rank-row" key={p.id}>
                        <b>{String(i + 1).padStart(2, "0")}</b>
                        <div>
                          <strong>{p.name}</strong>
                          <small>
                            {p.id.startsWith("unlinked:")
                              ? "Unlinked item / service"
                              : "Catalog product"}{" "}
                            · {p.units} net units
                          </small>
                        </div>
                        <span>{money(p.amount)}</span>
                      </div>
                    ))
                  ) : (
                    <Empty
                      title="No sales to rank"
                      description="Items are ranked by sold units less returns."
                      icon={ChartNoAxesCombined}
                    />
                  )}
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>
                      <Wallet size={16} className="text-amber" />
                      Expense breakdown
                    </h2>
                  </div>
                  {r.current.expenseCategories.length ? (
                    r.current.expenseCategories.map((c) => (
                      <div className="bridge-row" key={c.name}>
                        <div>
                          <span>{c.name}</span>
                          <strong>{money(c.amount)}</strong>
                        </div>
                        <div className="bridge-track">
                          <i
                            className="amber"
                            style={{
                              width:
                                Math.min(
                                  100,
                                  (c.amount / Math.max(r.current.expenses, 1)) *
                                    100,
                                ) + "%",
                            }}
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <Empty
                      icon={Wallet}
                      title="No expenses in this period"
                      description="Categories are calculated from your saved operating expenses."
                    />
                  )}
                </section>
              </div>
              <div className="metrics-grid book-metrics">
                <MetricTile
                  label="Inventory at FIFO cost"
                  value={
                    r.inventory.atCost === null
                      ? "Incomplete"
                      : money(r.inventory.atCost)
                  }
                  sub={`${r.inventory.unknownUnits} uncosted on-hand units`}
                  icon={Boxes}
                  tone="green"
                />
                <MetricTile
                  label="Purchases received"
                  value={money(r.purchases.amount)}
                  sub={`${r.purchases.count} receipt lines in period`}
                  icon={Truck}
                  tone="blue"
                />
                <MetricTile
                  label="Buying customers"
                  value={String(r.customers.buying)}
                  sub="Identified buyers with retained units"
                  icon={Users}
                  tone="purple"
                />
                <MetricTile
                  label="Repeat purchase rate"
                  value={
                    r.customers.rate === null
                      ? "—"
                      : r.customers.rate.toFixed(1) + "%"
                  }
                  sub={`${r.customers.repeat} repeat buyers this period`}
                  icon={Users}
                  tone="amber"
                />
              </div>
              <details className="book-method">
                <summary>Calculation methods & coverage</summary>
                <p>
                  Net sales = original sales less returns and cancellations
                  posted within the period. COGS = recorded FIFO acquisition
                  costs issued, less the original costs of credited units.
                  Custom sales use the total direct cost you supplied. Gross
                  profit = net sales − net COGS. Gross margin is shown only with
                  complete costs and positive net sales.
                </p>
                <p>
                  Repeat rate = buyers with at least two retained invoices ÷ all
                  identified buyers with retained invoices in the selected
                  period. Walk-in sales are excluded. Credits in a later period
                  affect that later period. Purchasing prices exclude
                  recoverable GST; no tax filing or bank reconciliation is
                  performed.
                </p>
              </details>
              <div className="business-report-actions">
                <button className="button secondary" onClick={download}>
                  <Download size={14} />
                  Download report
                </button>
                <button
                  className="button secondary"
                  onClick={() =>
                    edit("note", undefined, {
                      title: "Business performance · " + r.window.end,
                      body: reportText(r),
                      category: "Business reports",
                    })
                  }
                >
                  <NotebookPen size={14} />
                  Save report as note
                </button>
              </div>
            </>
          ) : (
            <div className="book-shortcuts">
              {[
                [
                  Truck,
                  "Suppliers",
                  "Manage supplier records",
                  "/business/suppliers",
                ],
                [
                  PackageCheck,
                  "Purchase receipts",
                  "Receive and cost inventory",
                  "/business/purchases",
                ],
                [
                  History,
                  "Stock movements",
                  "Trace every stock posting",
                  "/business/movements",
                ],
                [
                  ChartNoAxesCombined,
                  "Performance report",
                  "Review margins and products",
                  "/business/analytics",
                ],
              ].map(([I, t, d, href]) => {
                const Icon = I as typeof Package;
                return (
                  <Link href={String(href)} key={String(href)}>
                    <Icon size={17} />
                    <div>
                      <strong>{String(t)}</strong>
                      <small>{String(d)}</small>
                    </div>
                    <ArrowUpRight size={12} />
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
const listNames = {
  suppliers: "Supplier directory",
  purchases: "Purchase receipts",
  movements: "Stock movements",
  returns: "Returns & cancellations",
  audit: "Business audit trail",
};
type View = keyof typeof listNames;
type AnyRow = Supplier | Purchase | StockMovement | Reversal | BusinessAudit;
export function BusinessOperations({ view }: { view: View }) {
  const { data, open } = useWork();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pid, setPid] = useState("");
  const url =
    "/api/business?" +
    new URLSearchParams({
      view,
      page: String(page),
      q,
      ...(pid ? { productId: pid } : {}),
    }).toString();
  const { result, error, retry } = useBook<{
    rows: AnyRow[];
    total: number;
    limit: number;
  }>(url);
  const headers =
    view === "suppliers"
      ? ["Supplier", "Contact", "Email", "Phone", "Actions"]
      : view === "purchases"
        ? [
            "Product / reference",
            "Supplier",
            "Receipt date",
            "Units",
            "Unit cost",
            "Receipt value",
          ]
        : view === "movements"
          ? ["Product", "Movement", "Date", "Change", "Balance", "Reason"]
          : view === "returns"
            ? ["Original sale", "Type", "Date", "Units", "Credit", "Reason"]
            : ["Event", "Record", "Posting date", "Recorded at", "Details"];
  return (
    <section className="book-register">
      <div className="section-heading">
        <div>
          <div className="eyebrow">
            {view === "audit" ? "RECORD CONTROL" : "BUSINESS REGISTER"}
          </div>
          <h2>{listNames[view]}</h2>
          <p className="section-description">
            {view === "suppliers"
              ? "Private supplier contacts and receiving references."
              : view === "purchases"
                ? "Posted goods receipts add stock and establish FIFO acquisition costs."
                : view === "returns"
                  ? "Credit documents are separate from the original sale. No bank refund is sent."
                  : view === "movements"
                    ? "Opening balances, purchases, sales, counts, and returned stock."
                    : "Saved business changes with document references and server timestamps."}
          </p>
        </div>
        {view === "suppliers" ? (
          <button
            className="button primary"
            onClick={() => open("New supplier", <SupplierForm />)}
          >
            <Plus size={14} />
            Add supplier
          </button>
        ) : view === "purchases" ? (
          <button
            className="button secondary"
            onClick={() => open("Receive stock", <PurchaseLauncher />)}
          >
            <Plus size={14} />
            New receipt
          </button>
        ) : view === "returns" ? (
          <Link className="button secondary small" href="/business/sales">
            Select a sale
            <ArrowRight size={13} />
          </Link>
        ) : null}
      </div>
      <div className="panel table-panel">
        <div className="table-tools">
          <div className="search-field">
            <Search size={14} />
            <input
              aria-label={"Search " + view}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder={
                "Search " +
                (view === "audit" ? "event or record ID" : view) +
                "…"
              }
              maxLength={150}
            />
          </div>
          {(view === "purchases" || view === "movements") && (
            <select
              aria-label="Filter by product"
              className="field-input filter-select"
              value={pid}
              onChange={(e) => {
                setPid(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All products</option>
              {data.entries
                .filter((e) => e.kind === "product")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          )}
          <span className="record-count">
            {result ? `${result.total} records` : ""}
          </span>
        </div>
        {error || !result ? (
          <LoadState err={error} retry={retry} />
        ) : result.rows.length ? (
          <>
            <div
              className="table-scroll"
              role="region"
              tabIndex={0}
              aria-label={listNames[view]}
            >
              <table>
                <caption className="sr-only">
                  {listNames[view]} · private account records
                </caption>
                <thead>
                  <tr>
                    {headers.map((h) => (
                      <th scope="col" key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => {
                    if (view === "suppliers") {
                      const s = row as Supplier;
                      return (
                        <tr key={s.id}>
                          <td>
                            <button
                              className="table-title"
                              onClick={() =>
                                open(
                                  "Edit supplier",
                                  <SupplierForm supplier={s} />,
                                )
                              }
                            >
                              {s.name}
                            </button>
                          </td>
                          <td>{s.contact || "—"}</td>
                          <td>{s.email || "—"}</td>
                          <td>{s.phone || "—"}</td>
                          <td>
                            <div className="row-actions">
                              <button
                                className="icon-button"
                                aria-label={"Edit supplier " + s.name}
                                onClick={() =>
                                  open(
                                    "Edit supplier",
                                    <SupplierForm supplier={s} />,
                                  )
                                }
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                className="icon-button"
                                aria-label={"Archive supplier " + s.name}
                                onClick={() =>
                                  open(
                                    "Archive supplier",
                                    <ArchiveForm
                                      entity="supplier"
                                      title={s.name}
                                      id={s.id}
                                    />,
                                  )
                                }
                              >
                                <Archive size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }
                    if (view === "purchases") {
                      const r = row as Purchase;
                      return (
                        <tr key={r.id}>
                          <td>
                            <button
                              className="table-title"
                              onClick={() =>
                                open(
                                  "Goods receipt",
                                  <div className="invoice">
                                    <div className="eyebrow">
                                      NEXORA BUSINESS / GOODS RECEIVED
                                    </div>
                                    <h2>Purchase receipt</h2>
                                    <p className="muted">
                                      {r.reference} · {r.date} IST
                                    </p>
                                    <div className="invoice-metadata">
                                      <div>
                                        <small>Supplier</small>
                                        <strong>{r.supplierName}</strong>
                                      </div>
                                      <div>
                                        <small>Product</small>
                                        <strong>{r.productName}</strong>
                                      </div>
                                    </div>
                                    <div className="invoice-line">
                                      <span>
                                        {r.quantity} units × {money(r.unitCost)}
                                      </span>
                                      <strong>{money(r.amount)}</strong>
                                    </div>
                                    <p className="field-hint">
                                      {r.notes || "No receiving notes."}
                                    </p>
                                    <p className="field-hint">
                                      Stock receipt only, not proof of supplier
                                      payment or a GST tax invoice.
                                    </p>
                                    <div className="form-actions no-print">
                                      <button
                                        className="button secondary"
                                        onClick={() => window.print()}
                                      >
                                        Print / save receipt
                                      </button>
                                    </div>
                                  </div>,
                                )
                              }
                            >
                              {r.productName}
                            </button>
                            <small>{r.reference}</small>
                          </td>
                          <td>{r.supplierName}</td>
                          <td>{r.date}</td>
                          <td>{r.quantity}</td>
                          <td>{money(r.unitCost)}</td>
                          <td>{money(r.amount)}</td>
                        </tr>
                      );
                    }
                    if (view === "movements") {
                      const r = row as StockMovement;
                      return (
                        <tr key={r.id}>
                          <td>
                            <b>{r.productName}</b>
                          </td>
                          <td>
                            <Status tone={r.change > 0 ? "green" : "purple"}>
                              {r.type === "legacy"
                                ? "Historical movement"
                                : r.type}
                            </Status>
                          </td>
                          <td>{r.date}</td>
                          <td className={r.change > 0 ? "text-green" : ""}>
                            {r.change > 0 ? "+" : ""}
                            {r.change}
                          </td>
                          <td>
                            {r.before === null
                              ? "Not recorded"
                              : `${r.before} → ${r.after}`}
                          </td>
                          <td className="wrap-cell">
                            {r.reason}
                            <small>
                              {r.referenceId?.slice(0, 8).toUpperCase()}
                            </small>
                          </td>
                        </tr>
                      );
                    }
                    if (view === "returns") {
                      const r = row as Reversal;
                      return (
                        <tr key={r.id}>
                          <td>
                            <b>{r.title}</b>
                            <small>
                              INV-{r.saleId.slice(0, 8).toUpperCase()}
                            </small>
                          </td>
                          <td>
                            <Status tone="amber">
                              {r.type === "return" ? "Return" : "Cancellation"}
                            </Status>
                          </td>
                          <td>{r.date}</td>
                          <td>{r.quantity}</td>
                          <td>−{money(r.amount)}</td>
                          <td className="wrap-cell">
                            {r.reason}
                            <small>
                              {r.recoverCost
                                ? "Original cost reversed"
                                : "Not restocked · cost retained"}
                            </small>
                          </td>
                        </tr>
                      );
                    }
                    const r = row as BusinessAudit;
                    return (
                      <tr key={r.id}>
                        <td>
                          <Status tone="green">
                            {r.event.replaceAll(".", " / ")}
                          </Status>
                        </td>
                        <td>
                          {r.entity}
                          <small>{r.entityId.slice(0, 8).toUpperCase()}</small>
                        </td>
                        <td>{r.date}</td>
                        <td>
                          {new Date(r.createdAt).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          IST
                        </td>
                        <td>
                          <button
                            className="text-link"
                            onClick={() =>
                              open(
                                "Audit receipt",
                                <div className="audit-receipt">
                                  <div className="eyebrow">POSTED COMMAND</div>
                                  <h3>{r.event}</h3>
                                  <p>Record: {r.entityId}</p>
                                  <dl>
                                    {Object.entries(r.details).map(([k, v]) => (
                                      <div key={k}>
                                        <dt>{k.replace(/([A-Z])/g, " $1")}</dt>
                                        <dd>
                                          {typeof v === "number" &&
                                          /amount|unitCost$|knownCost$|price$/i.test(
                                            k,
                                          )
                                            ? money(v)
                                            : String(v)}
                                        </dd>
                                      </div>
                                    ))}
                                  </dl>
                                  <small>
                                    {r.createdAt} · Server timestamp
                                  </small>
                                </div>,
                              )
                            }
                          >
                            Inspect
                            <ArrowUpRight size={12} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="table-pagination">
              <span>
                Page {page} of{" "}
                {Math.max(1, Math.ceil(result.total / result.limit))}
              </span>
              <div>
                <button
                  className="icon-button"
                  aria-label="Previous page"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  className="icon-button"
                  aria-label="Next page"
                  disabled={page * result.limit >= result.total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <Empty
            icon={
              view === "suppliers"
                ? Truck
                : view === "movements"
                  ? History
                  : view === "purchases"
                    ? PackageCheck
                    : view === "returns"
                      ? Undo2
                      : ShieldCheck
            }
            title={
              q || pid
                ? "No matching records"
                : "No " + (view === "audit" ? "business events" : view) + " yet"
            }
            description={
              q || pid
                ? "Try a different search or product."
                : view === "suppliers"
                  ? "Add a supplier before receiving your first purchase."
                  : view === "purchases"
                    ? "Receive stock against a supplier bill to start the purchase register."
                    : view === "movements"
                      ? "Stock activity appears when you set opening stock, receive a purchase, record a sale, or post a count."
                      : view === "returns"
                        ? "Choose a posted sale to record a credit with a reason."
                        : "Your next saved business change will create an audit receipt."
            }
          >
            {q || pid ? (
              <button
                className="button secondary small"
                onClick={() => {
                  setQ("");
                  setPid("");
                  setPage(1);
                }}
              >
                Clear filters
              </button>
            ) : null}
          </Empty>
        )}
      </div>
    </section>
  );
}
