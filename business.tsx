"use client";
import { useState, useRef } from "react";
import {
  Plus,
  Search,
  Package,
  Receipt,
  Wallet,
  Users,
  Pencil,
  Undo2,
  Archive,
  ChevronLeft,
  ChevronRight,
  Printer,
  IndianRupee,
} from "lucide-react";
import { useWork } from "./provider";
import { useEditor, useRemove } from "./editor";
import { Empty, Status } from "./ui";
import {
  BusinessOperations,
  BusinessOverview,
  BusinessTabs,
  PurchaseLauncher,
} from "./business-operations";
import { StockCountForm } from "./business-forms";
import { dateLabel, money, type Entry } from "@/lib/types";
export function Invoice({ record: initial }: { record: Entry }) {
  const { data, mutate, notify } = useWork();
  const [saving, setSaving] = useState(false);
  const requestKey = useRef<{ status: string; id: string } | null>(null);
  const credits = data.reversals.filter((v) => v.saleId === initial.id);
  const credited = credits.reduce((a, x) => a + x.amount, 0);
  const record =
    data.entries.find((e) => e.kind === "sale" && e.id === initial.id) ||
    initial;
  return (
    <div className="invoice">
      <div className="invoice-top">
        <div className="eyebrow">NEXORA BUSINESS OS</div>
        <Status tone={record.status === "Paid" ? "green" : "amber"}>
          {record.status === "Paid" ? "Recorded sale" : record.status}
        </Status>
      </div>
      <h2>Sales invoice</h2>
      <p className="muted">INV-{record.id.slice(0, 8).toUpperCase()}</p>
      <div className="invoice-metadata">
        <div>
          <small>Issued by</small>
          <strong>{data.profile.name}</strong>
        </div>
        <div>
          <small>Billed to</small>
          <strong>{String(record.meta.customer || "Walk-in customer")}</strong>
        </div>
        <div>
          <small>Issue date</small>
          <strong>{dateLabel(record.date, true)}</strong>
        </div>
      </div>
      <div className="invoice-line">
        <span>Description</span>
        <span>Amount</span>
      </div>
      <div className="invoice-line">
        <div>
          <strong>{record.title}</strong>
          <small>
            {record.quantity} unit{record.quantity !== 1 ? "s" : ""}
          </small>
        </div>
        <strong>{money(record.amount)}</strong>
      </div>
      <div className="invoice-total">
        <span>Original recorded sale</span>
        <strong>{money(record.amount)}</strong>
      </div>
      {credits.length > 0 && (
        <div className="invoice-credits">
          <h3>Credit history</h3>
          {credits.map((r) => (
            <div key={r.id}>
              <span>
                {r.type === "return" ? "Return" : "Cancellation"} · {r.date}
                <small>
                  {r.quantity} units · {r.reason} ·{" "}
                  {r.recoverCost ? "Cost reversed" : "Cost retained"}
                </small>
              </span>
              <b>−{money(r.amount)}</b>
            </div>
          ))}
          <p>
            Net recorded sale <strong>{money(record.amount - credited)}</strong>
          </p>
        </div>
      )}
      <p className="field-hint">
        Amounts in INR, as recorded. This is a sales receipt, not a GST tax
        invoice. No tax or bank payment is processed.
      </p>
      <label className="fulfillment-control no-print">
        Order fulfillment
        <select
          className="field-input filter-select"
          aria-label="Order fulfillment status"
          disabled={saving || record.status !== "Paid"}
          value={String(record.meta.fulfillment || "Recorded")}
          onChange={async (e) => {
            setSaving(true);
            try {
              const status = e.target.value;
              if (requestKey.current?.status !== status)
                requestKey.current = { status, id: crypto.randomUUID() };
              await mutate(
                {
                  requestId: requestKey.current.id,
                  action: "order-status",
                  id: record.id,
                  status: e.target.value,
                },
                "Order status updated.",
              );
            } catch (err) {
              notify((err as Error).message, true);
            } finally {
              setSaving(false);
            }
          }}
        >
          <option>Recorded</option>
          <option>Processing</option>
          <option>Fulfilled</option>
        </select>
      </label>
      <div className="form-actions no-print">
        <button className="button primary" onClick={() => window.print()}>
          <Printer size={15} />
          Print / save PDF
        </button>
      </div>
    </div>
  );
}
function CustomerDetail({ customer }: { customer: Entry }) {
  const { data, open } = useWork();
  const edit = useEditor();
  const history = data.entries.filter(
    (e) => e.kind === "sale" && e.meta.customerId === customer.id,
  );
  const sales = history.map((s) => {
    const c = data.reversals.filter((r) => r.saleId === s.id);
    return {
      ...s,
      retained: s.quantity - c.reduce((n, v) => n + v.quantity, 0),
      net: s.amount - c.reduce((n, v) => n + v.amount, 0),
    };
  });
  const kept = sales.filter((s) => s.retained > 0);
  return (
    <div className="customer-detail">
      <div className="panel-heading">
        <h2>{customer.title}</h2>
        <Status>{customer.category}</Status>
      </div>
      <p>
        {String(customer.meta.email || "No email saved")}
        {customer.meta.phone ? " · " + String(customer.meta.phone) : ""}
      </p>
      {customer.body && <p className="preserve">{customer.body}</p>}
      <div className="soft-callout green">
        <span>Retained purchases · {kept.length}</span>
        <strong>{money(sales.reduce((n, r) => n + r.net, 0))}</strong>
      </div>
      <p className="field-hint">
        {kept.length >= 2
          ? "Repeat customer"
          : "Repeat purchase requires two retained sales"}{" "}
        · Linked by customer ID, not display name.
      </p>
      <h3>Purchase history</h3>
      {history.length ? (
        sales.map((r) => (
          <button
            key={r.id}
            className="transaction-row"
            onClick={() => open("Sales invoice", <Invoice record={r} />)}
          >
            <Receipt size={15} className="text-green" />
            <div>
              <strong>{r.title}</strong>
              <small>{dateLabel(r.date, true)}</small>
            </div>
            <b>{money(r.net)}</b>
          </button>
        ))
      ) : (
        <p className="muted">No sales linked to this customer yet.</p>
      )}
      <div className="form-actions">
        <button
          className="button secondary"
          onClick={() => edit("customer", customer)}
        >
          <Pencil size={13} />
          Edit customer
        </button>
      </div>
    </div>
  );
}
export function Metric({
  label,
  value,
  detail,
  icon: Icon,
  color = "purple",
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Package;
  color?: string;
}) {
  return (
    <div className="metric-card">
      <div>
        <span>{label}</span>
        <span className={"panel-icon " + color}>
          <Icon size={16} />
        </span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
function LedgerTable({
  kind,
}: {
  kind: "product" | "sale" | "expense" | "customer";
}) {
  const { data, open } = useWork();
  const edit = useEditor();
  const remove = useRemove();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("All");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState("recent");
  const all = data.entries.filter((e) => e.kind === kind);
  const rows = all.filter(
    (e) =>
      (
        e.title +
        " " +
        e.category +
        " " +
        (e.meta.customer || "") +
        " " +
        (e.meta.email || "")
      )
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (filter === "All" ||
        e.category === filter ||
        (filter === "Low stock" &&
          e.quantity <= Number(e.meta.threshold ?? 5))),
  );
  rows.sort((a, b) =>
    sort === "name"
      ? a.title.localeCompare(b.title)
      : sort === "amount"
        ? b.amount - a.amount
        : sort === "stock"
          ? a.quantity - b.quantity
          : b.date.localeCompare(a.date),
  );
  const i = Math.min(page, Math.max(0, Math.ceil(rows.length / 8) - 1));
  const fields =
    kind === "product"
      ? ["Product", "Category", "Unit price", "Stock", "Status"]
      : kind === "sale"
        ? ["Sale / invoice", "Customer", "Date", "Amount", "Status"]
        : kind === "expense"
          ? ["Description", "Category", "Date", "Amount"]
          : ["Customer", "Segment", "Email", "Purchases"];
  return (
    <section className="panel table-panel">
      <div className="table-tools">
        <div className="search-field">
          <Search size={15} />
          <input
            aria-label={"Search " + kind + " records"}
            placeholder={`Search ${kind === "product" ? "inventory" : kind + "s"}…`}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <select
          className="field-input filter-select"
          aria-label="Filter by category"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(0);
          }}
        >
          <option value="All">All categories</option>
          {kind === "product" && <option>Low stock</option>}
          {[...new Set(all.map((e) => e.category))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          className="field-input filter-select ledger-sort"
          aria-label="Sort records"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(0);
          }}
        >
          <option value="recent">Newest first</option>
          <option value="name">Name A–Z</option>
          {kind !== "customer" && (
            <option value="amount">Highest amount</option>
          )}
          {kind === "product" && <option value="stock">Lowest stock</option>}
        </select>
        <button className="button secondary small" onClick={() => edit(kind)}>
          <Plus size={13} />
          {kind === "sale" ? "Record sale" : `Add ${kind}`}
        </button>
      </div>
      {rows.length ? (
        <>
          <div
            className="table-scroll"
            role="region"
            tabIndex={0}
            aria-label={kind + " records table"}
          >
            <table>
              <caption className="sr-only">
                {rows.length} matching {kind} records
              </caption>
              <thead>
                <tr>
                  {fields.map((f) => (
                    <th key={f} scope="col">
                      {f}
                    </th>
                  ))}
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(i * 8, i * 8 + 8).map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button
                        className="table-title"
                        onClick={() =>
                          kind === "sale"
                            ? open("Sales invoice", <Invoice record={r} />)
                            : kind === "customer"
                              ? open(
                                  "Customer details",
                                  <CustomerDetail customer={r} />,
                                )
                              : edit(kind, r)
                        }
                      >
                        {r.title}
                      </button>
                      {kind === "sale" && (
                        <small>INV-{r.id.slice(0, 8).toUpperCase()}</small>
                      )}
                    </td>
                    {kind === "product" ? (
                      <>
                        <td>{r.category}</td>
                        <td>{money(r.amount)}</td>
                        <td>{r.quantity}</td>
                        <td>
                          <Status
                            tone={
                              r.quantity <= Number(r.meta.threshold ?? 5)
                                ? "amber"
                                : "green"
                            }
                          >
                            {r.quantity === 0
                              ? "Out of stock"
                              : r.quantity <= Number(r.meta.threshold ?? 5)
                                ? "Low stock"
                                : "In stock"}
                          </Status>
                        </td>
                      </>
                    ) : kind === "sale" ? (
                      <>
                        <td>{String(r.meta.customer || "Walk-in customer")}</td>
                        <td>{dateLabel(r.date, true)}</td>
                        <td>{money(r.amount)}</td>
                        <td>
                          <Status
                            tone={r.status === "Paid" ? "green" : "amber"}
                          >
                            {r.status === "Paid" ? "Recorded" : r.status}
                          </Status>
                        </td>
                      </>
                    ) : kind === "expense" ? (
                      <>
                        <td>{r.category}</td>
                        <td>{dateLabel(r.date, true)}</td>
                        <td>{money(r.amount)}</td>
                      </>
                    ) : (
                      <>
                        <td>{r.category}</td>
                        <td>{String(r.meta.email || "—")}</td>
                        <td>
                          {
                            data.entries.filter(
                              (e) =>
                                e.kind === "sale" &&
                                e.meta.customerId === r.id &&
                                e.status !== "Cancelled" &&
                                e.status !== "Returned",
                            ).length
                          }
                        </td>
                      </>
                    )}
                    <td>
                      <div className="row-actions">
                        <button
                          className="icon-button"
                          aria-label={`${kind === "sale" ? "View invoice for" : "Edit"} ${r.title}`}
                          onClick={() =>
                            kind === "sale"
                              ? open("Sales invoice", <Invoice record={r} />)
                              : edit(kind, r)
                          }
                        >
                          {kind === "sale" ? (
                            <Receipt size={14} />
                          ) : (
                            <Pencil size={14} />
                          )}
                        </button>
                        {kind === "product" && (
                          <button
                            className="icon-button"
                            aria-label={"Adjust stock for " + r.title}
                            title="Adjust stock"
                            onClick={() =>
                              open(
                                "Adjust stock",
                                <StockCountForm product={r} />,
                              )
                            }
                          >
                            <Package size={14} />
                          </button>
                        )}
                        <button
                          className="icon-button"
                          disabled={
                            kind === "sale" &&
                            ["Cancelled", "Returned"].includes(r.status)
                          }
                          aria-label={`${kind === "sale" ? "Return or cancel" : "Archive"} ${r.title}`}
                          onClick={() => remove(r)}
                        >
                          {kind === "sale" ? (
                            <Undo2 size={14} />
                          ) : (
                            <Archive size={14} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-pagination">
            <span>
              {rows.length} record{rows.length !== 1 ? "s" : ""} · Page {i + 1}{" "}
              of {Math.ceil(rows.length / 8)}
            </span>
            <div>
              <button
                className="icon-button"
                aria-label="Previous page"
                disabled={i === 0}
                onClick={() => setPage(i - 1)}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                className="icon-button"
                aria-label="Next page"
                disabled={(i + 1) * 8 >= rows.length}
                onClick={() => setPage(i + 1)}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </>
      ) : (
        <Empty
          icon={
            kind === "product"
              ? Package
              : kind === "customer"
                ? Users
                : kind === "sale"
                  ? Receipt
                  : Wallet
          }
          title={all.length ? "No matching records" : `Add your first ${kind}`}
          description={
            all.length
              ? "Try another search or category."
              : `Your ${kind} records will appear here. Nothing is added until you save it.`
          }
        >
          {all.length ? (
            <button
              className="button secondary small"
              onClick={() => {
                setQ("");
                setFilter("All");
                setPage(0);
              }}
            >
              Clear filters
            </button>
          ) : (
            <button
              className="button secondary small"
              onClick={() => edit(kind)}
            >
              <Plus size={13} />
              Create first {kind}
            </button>
          )}
        </Empty>
      )}
    </section>
  );
}
export function Business({ tab = "overview" }: { tab?: string }) {
  const { open } = useWork();
  const edit = useEditor();
  const names: Record<string, string> = {
    inventory: "Product inventory",
    sales: "Sales ledger",
    expenses: "Operating expenses",
    customers: "Customer directory",
  };
  return (
    <div className="inner-page business-workspace">
      <header className="business-masthead">
        <div className="business-mast-art" aria-hidden="true" />
        <div className="business-mast-copy">
          <div className="eyebrow">
            <span className="signal-dot" /> NEXORA BUSINESS OS
          </div>
          <h1>Business workspace</h1>
          <p>
            Inventory, transactions, and performance. One reconciled workspace.
          </p>
          <div className="business-context">
            <span>
              <IndianRupee size={12} />
              INR
            </span>
            <i />
            <span>India · IST</span>
            <i />
            <span>Private ledger</span>
          </div>
        </div>
        <div className="business-mast-actions">
          <button
            className="button secondary small"
            onClick={() => open("Receive stock", <PurchaseLauncher />)}
          >
            <Package size={14} />
            Receive stock
          </button>
          <button className="button primary small" onClick={() => edit("sale")}>
            <Plus size={14} />
            Record sale
          </button>
        </div>
      </header>
      <BusinessTabs tab={tab} />
      {tab === "overview" || tab === "analytics" ? (
        <BusinessOverview detailed={tab === "analytics"} />
      ) : names[tab] ? (
        <>
          <div className="section-heading">
            <div>
              <h2>{names[tab]}</h2>
              <p className="section-description">
                {tab === "inventory"
                  ? "Maintain your catalog and reorder points. Change quantities with a receipt or a documented count."
                  : tab === "sales"
                    ? "Original invoices stay in your ledger. Returns and cancellations have separate credit records."
                    : tab === "expenses"
                      ? "Record operating costs here. Inventory purchases belong in Purchase receipts, not expenses."
                      : "Private contact details, ID-linked purchase history, and repeat purchase activity."}
              </p>
            </div>
          </div>
          <LedgerTable
            key={tab}
            kind={
              tab === "inventory"
                ? "product"
                : tab === "sales"
                  ? "sale"
                  : tab === "expenses"
                    ? "expense"
                    : "customer"
            }
          />
        </>
      ) : (
        <BusinessOperations
          key={tab}
          view={
            tab as "suppliers" | "purchases" | "movements" | "returns" | "audit"
          }
        />
      )}
    </div>
  );
}
