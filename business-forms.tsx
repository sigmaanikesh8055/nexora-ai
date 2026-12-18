"use client";
import { useState, useRef } from "react";
import { PackageCheck, ShieldCheck, Archive, Save } from "lucide-react";
import { api, useWork } from "./provider";
import { Busy } from "./ui";
import {
  indiaDate,
  rupeesToPaise,
  apportioned,
  type Supplier,
} from "@/lib/business";
import { money, type Entry } from "@/lib/types";
/** A key belongs to one opened form, never to an amount or product name. A retry keeps it. */
export function useBusinessPost() {
  const { refresh, notify } = useWork();
  const key = useRef<string | null>(null);
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return {
    busy,
    err,
    setErr,
    post: async (command: object, message: string, done: () => void) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      setErr("");
      try {
        key.current ??= crypto.randomUUID();
        const r = await api<{ ok: boolean; id: string; replayed: boolean }>(
          "/api/business",
          { requestId: key.current, command },
        );
        if (!r.ok) throw new Error("The transaction did not complete.");
        done();
        notify(
          r.replayed ? "Already recorded. No duplicate was created." : message,
        );
        await refresh().catch(() =>
          notify(
            "Saved successfully. Refresh records to update this view; do not resubmit.",
          ),
        );
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
  };
}
export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const { close } = useWork();
  const { post, busy, err } = useBusinessPost();
  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void post(
          {
            type: "supplier.save",
            id: supplier?.id,
            name: f.get("name"),
            contact: f.get("contact"),
            email: f.get("email"),
            phone: f.get("phone"),
            notes: f.get("notes"),
          },
          "Supplier saved.",
          close,
        );
      }}
    >
      <p className="field-hint">
        Keep supplier contacts alongside their purchase receipts. Contact
        details stay private to this workspace.
      </p>
      <label>
        Supplier name
        <input
          name="name"
          required
          maxLength={180}
          autoFocus
          defaultValue={supplier?.name}
          placeholder="Supplier or company name"
        />
      </label>
      <label>
        Contact person
        <input
          name="contact"
          maxLength={120}
          defaultValue={supplier?.contact}
        />
      </label>
      <div className="form-grid">
        <label>
          Email address
          <input
            type="email"
            name="email"
            maxLength={254}
            defaultValue={supplier?.email}
          />
        </label>
        <label>
          Phone number
          <input
            type="tel"
            name="phone"
            maxLength={30}
            defaultValue={supplier?.phone}
            placeholder="+91"
          />
        </label>
      </div>
      <label>
        Notes
        <textarea
          name="notes"
          rows={3}
          maxLength={3000}
          defaultValue={supplier?.notes}
        />
      </label>
      {err && (
        <div role="alert" className="form-error">
          {err}
        </div>
      )}
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={close}>
          Cancel
        </button>
        <button className="button primary" disabled={busy}>
          {busy ? (
            <Busy />
          ) : (
            <>
              <Save size={14} />
              Save supplier
            </>
          )}
        </button>
      </div>
    </form>
  );
}
export function PurchaseForm({
  suppliers,
  initialProduct,
}: {
  suppliers: Supplier[];
  initialProduct?: string;
}) {
  const { data, close } = useWork();
  const { post, busy, err, setErr } = useBusinessPost();
  const products = data.entries.filter((e) => e.kind === "product");
  const [product, setProduct] = useState(initialProduct || "");
  const [qty, setQty] = useState("1");
  const [cost, setCost] = useState("");
  const [supplier, setSupplier] = useState("");
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState(suppliers);
  const [searching, setSearching] = useState(false);
  let total = "—";
  try {
    total = money(rupeesToPaise(cost) * Number(qty));
  } catch {}
  const find = async () => {
    setSearching(true);
    try {
      const d = await api<{ rows: Supplier[] }>(
        "/api/business?view=suppliers&q=" + encodeURIComponent(query),
      );
      setOptions(d.rows);
      if (!d.rows.some((s) => s.id === supplier)) setSupplier("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSearching(false);
    }
  };
  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        try {
          void post(
            {
              type: "purchase.receive",
              productId: product,
              supplierId: supplier,
              reference: f.get("reference"),
              quantity: Number(qty),
              unitCost: rupeesToPaise(cost),
              date: f.get("date"),
              notes: f.get("notes"),
            },
            "Purchase received. Stock and FIFO cost layer recorded.",
            close,
          );
        } catch (e) {
          setErr((e as Error).message);
        }
      }}
    >
      <div className="business-notice">
        <PackageCheck size={17} />
        <p>
          Record goods already received. This adds stock and acquisition cost;
          it does not record an operating expense or send a payment.
        </p>
      </div>
      <label>
        Product
        <select
          aria-label="Product"
          name="productId"
          required
          value={product}
          onChange={(e) => setProduct(e.target.value)}
        >
          <option value="">Choose a product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} · {p.quantity} on hand
            </option>
          ))}
        </select>
      </label>
      <label>
        Supplier
        <select
          aria-label="Supplier"
          name="supplierId"
          required
          value={supplier}
          onChange={(e) => setSupplier(e.target.value)}
        >
          <option value="">Choose a supplier</option>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="supplier-lookup">
        <input
          className="field-input"
          value={query}
          aria-label="Find another supplier"
          maxLength={150}
          placeholder="Search supplier directory…"
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          disabled={searching}
          type="button"
          className="button secondary small"
          onClick={find}
        >
          Find
        </button>
      </div>
      <div className="form-grid">
        <label>
          Units received
          <input
            type="number"
            min={1}
            max={1000000}
            step={1}
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>
        <label>
          Acquisition cost / unit (₹)
          <input
            inputMode="decimal"
            required
            value={cost}
            placeholder="0.00"
            onChange={(e) => setCost(e.target.value)}
          />
        </label>
      </div>
      <p className="field-hint">
        Use documented landed unit cost, excluding recoverable GST. One line per
        product on a supplier bill.
      </p>
      <div className="form-grid">
        <label>
          Supplier bill reference
          <input
            name="reference"
            required
            maxLength={90}
            placeholder="Bill or delivery note number"
          />
        </label>
        <label>
          Received date (IST)
          <input
            type="date"
            name="date"
            required
            defaultValue={indiaDate()}
            max={indiaDate()}
          />
        </label>
      </div>
      <label>
        Receiving notes
        <textarea maxLength={3000} name="notes" rows={2} />
      </label>
      <div className="soft-callout green">
        <span>Stock acquisition value</span>
        <strong>{total}</strong>
      </div>
      {err && (
        <div className="form-error" role="alert">
          {err}
        </div>
      )}
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={close}>
          Cancel
        </button>
        <button disabled={busy} className="button primary">
          {busy ? (
            <Busy />
          ) : (
            <>
              <PackageCheck size={14} />
              Confirm receipt
            </>
          )}
        </button>
      </div>
    </form>
  );
}
export function StockCountForm({ product }: { product: Entry }) {
  const { close } = useWork();
  const { post, busy, err, setErr } = useBusinessPost();
  const [qty, setQty] = useState(String(product.quantity));
  const delta = Number(qty) - product.quantity;
  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        try {
          const cost = String(f.get("cost") || "").trim();
          void post(
            {
              type: "stock.count",
              productId: product.id,
              expectedQuantity: product.quantity,
              newQuantity: Number(qty),
              unitCost: delta > 0 && cost !== "" ? rupeesToPaise(cost) : null,
              date: f.get("date"),
              reason: f.get("reason"),
            },
            "Stock count reconciled. Movement recorded.",
            close,
          );
        } catch (e) {
          setErr((e as Error).message);
        }
      }}
    >
      <p className="dialog-copy">
        Reconcile the physical count for <strong>{product.title}</strong>. Use a
        purchase receipt for supplier deliveries.
      </p>
      <div className="soft-callout">
        <span>Current recorded balance</span>
        <strong>{product.quantity} units</strong>
      </div>
      <div className="form-grid">
        <label>
          Counted quantity
          <input
            type="number"
            min={0}
            max={1000000}
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>
        <label>
          Count date (IST)
          <input
            type="date"
            name="date"
            max={indiaDate()}
            defaultValue={indiaDate()}
            required
          />
        </label>
      </div>
      {delta > 0 && (
        <label>
          Documented unit cost (₹)
          <input
            inputMode="decimal"
            name="cost"
            placeholder="Leave blank if unknown"
          />
          <small>Unknown cost is not treated as zero in gross profit.</small>
        </label>
      )}
      <label>
        Reason for adjustment
        <textarea
          name="reason"
          minLength={5}
          maxLength={500}
          required
          rows={3}
          placeholder="Explain the physical count difference"
        />
      </label>
      <p className="field-hint">
        This will post {delta > 0 ? "+" : ""}
        {Number.isFinite(delta) ? delta : 0} units and retain the before/after
        balance in movement history.
      </p>
      {err && (
        <div role="alert" className="form-error">
          {err}
        </div>
      )}
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={close}>
          Cancel
        </button>
        <button className="button primary" disabled={busy || delta === 0}>
          {busy ? <Busy /> : "Confirm stock count"}
        </button>
      </div>
    </form>
  );
}
export function CreditForm({ sale }: { sale: Entry }) {
  const { data, close } = useWork();
  const { post, busy, err } = useBusinessPost();
  const credited = data.reversals
    .filter((r) => r.saleId === sale.id)
    .reduce((n, r) => n + r.quantity, 0);
  const available = sale.quantity - credited;
  const [mode, setMode] = useState<"return" | "cancellation">("return");
  const [units, setUnits] = useState(available);
  const [recover, setRecover] = useState(true);
  const [approved, setApproved] = useState(false);
  const qty = mode === "cancellation" ? available : units;
  const amount =
    qty > 0 && Number.isInteger(qty) && qty <= available
      ? apportioned(sale.amount, sale.quantity, credited, qty)
      : 0;
  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void post(
          {
            type: "sale.reverse",
            saleId: sale.id,
            kind: mode,
            recoverCost: mode === "cancellation" || recover,
            quantity: qty,
            date: f.get("date"),
            reason: f.get("reason"),
            confirmed: approved,
          },
          mode === "return"
            ? "Return posted. Original invoice retained."
            : "Sale cancelled with a recorded credit.",
          close,
        );
      }}
    >
      <div className="business-notice">
        <ShieldCheck size={17} />
        <p>
          The original invoice is retained. This records a ledger credit, not a
          bank refund. Choose whether the goods and their original costs are
          recovered.
        </p>
      </div>
      <strong>{sale.title}</strong>
      <label>
        Credit type
        <select
          aria-label="Credit type"
          name="creditType"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value as typeof mode);
            setRecover(true);
            setApproved(false);
          }}
        >
          <option value="return">Sales return</option>
          <option
            value="cancellation"
            disabled={credited > 0 || sale.meta.fulfillment === "Fulfilled"}
          >
            Cancel entire unfulfilled sale
          </option>
        </select>
      </label>
      {mode === "return" && (
        <label>
          Return disposition
          <select
            aria-label="Return disposition"
            value={recover ? "recover" : "retain"}
            onChange={(e) => {
              setRecover(e.target.value === "recover");
              setApproved(false);
            }}
          >
            <option value="recover">
              {sale.meta.productId
                ? "Saleable goods — restore stock and original cost"
                : "Reverse the original direct cost"}
            </option>
            <option value="retain">
              {sale.meta.productId
                ? "Not restockable — retain original cost"
                : "Unrecovered service cost — retain original cost"}
            </option>
          </select>
          <small>
            {recover
              ? "The credit reverses the cost allocated to eligible units."
              : "The credit reduces net sales only. No stock is added and no COGS is reversed."}
          </small>
        </label>
      )}
      <div className="form-grid">
        <label>
          Units to credit
          <input
            type="number"
            min={1}
            max={available}
            value={qty}
            readOnly={mode === "cancellation"}
            onChange={(e) => {
              setUnits(Number(e.target.value));
              setApproved(false);
            }}
            required
          />
          <small>{available} eligible units</small>
        </label>
        <label>
          Credit date (IST)
          <input
            type="date"
            name="date"
            defaultValue={indiaDate()}
            min={sale.date}
            max={indiaDate()}
            required
          />
        </label>
      </div>
      <label>
        Reason
        <textarea
          name="reason"
          minLength={5}
          maxLength={500}
          required
          placeholder="Reason for return or cancellation"
          rows={3}
        />
      </label>
      <div className="soft-callout">
        <span>Credit against original sale</span>
        <strong>{money(amount)}</strong>
      </div>
      <label className="inline-checkbox">
        <input
          type="checkbox"
          checked={approved}
          required
          onChange={(e) => setApproved(e.target.checked)}
        />
        <span>I confirm this credit and any linked stock restoration.</span>
      </label>
      {err && (
        <p className="form-error" role="alert">
          {err}
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={close}>
          Cancel
        </button>
        <button
          className="button primary"
          disabled={busy || !approved || available <= 0}
        >
          {busy ? <Busy /> : "Post credit"}
        </button>
      </div>
    </form>
  );
}
export function ArchiveForm({
  id,
  entity,
  title,
}: {
  id: string;
  entity: "supplier" | "product" | "customer" | "expense";
  title: string;
}) {
  const { close } = useWork();
  const { post, busy, err } = useBusinessPost();
  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void post(
          {
            type: "record.archive",
            id,
            entity,
            reason: f.get("reason"),
            confirmed: true,
          },
          "Record archived. Audit history retained.",
          close,
        );
      }}
    >
      <p className="dialog-copy">
        Archive <strong>{title}</strong>?{" "}
        {entity === "expense"
          ? "This expense will no longer be included in operating expense totals."
          : "The record will no longer be available for new transactions."}{" "}
        Existing financial history is retained.
      </p>
      <label>
        Reason
        <textarea
          name="reason"
          rows={3}
          minLength={5}
          maxLength={500}
          required
        />
      </label>
      {err && (
        <div className="form-error" role="alert">
          {err}
        </div>
      )}
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={close}>
          Cancel
        </button>
        <button className="button danger" disabled={busy}>
          {busy ? (
            <Busy />
          ) : (
            <>
              <Archive size={14} />
              Confirm archive
            </>
          )}
        </button>
      </div>
    </form>
  );
}
