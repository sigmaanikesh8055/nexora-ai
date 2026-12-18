"use client";
import { useState, useRef, type FormEvent } from "react";
import { ArrowRight, Check, TriangleAlert, Save, Trash2 } from "lucide-react";
import { useWork } from "./provider";
import { day, money, type Entry, type Kind, type Meta } from "@/lib/types";
import { Busy, Toggle } from "./ui";
import { ArchiveForm, CreditForm } from "./business-forms";
import { indiaDate, rupeesToPaise } from "@/lib/business";
export const nouns: Record<Kind, string> = {
  task: "task",
  note: "note",
  project: "project",
  product: "product",
  sale: "sale",
  expense: "expense",
  customer: "customer",
  workflow: "workflow",
};
export function useEditor() {
  const { open } = useWork();
  return (kind: Kind, entry?: Entry, prefill?: Partial<Entry>) =>
    open(
      `${entry ? "Edit" : kind === "sale" ? "Record" : "New"} ${nouns[kind]}`,
      <EntryEditor kind={kind} entry={entry} prefill={prefill} />,
    );
}
export function ConfirmAction({
  description,
  label = "Confirm",
  run,
  danger = false,
}: {
  description: string;
  label?: string;
  run: () => Promise<void>;
  danger?: boolean;
}) {
  const { close } = useWork();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <>
      <p className="dialog-copy">{description}</p>
      {err && (
        <p className="form-error" role="alert">
          {err}
        </p>
      )}
      <div className="form-actions">
        <button onClick={close} className="button secondary">
          Cancel
        </button>
        <button
          disabled={busy}
          className={"button " + (danger ? "danger" : "primary")}
          onClick={async () => {
            setBusy(true);
            try {
              await run();
              close();
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? (
            <Busy />
          ) : (
            <>
              {danger ? <Trash2 size={15} /> : <Check size={15} />} {label}
            </>
          )}
        </button>
      </div>
    </>
  );
}
export function useRemove() {
  const { open, mutate } = useWork();
  return (e: Entry) => {
    if (e.kind === "sale") {
      open("Return or cancel sale", <CreditForm sale={e} />);
      return;
    }
    if (e.kind === "product" || e.kind === "customer" || e.kind === "expense") {
      open(
        `Archive ${e.kind}`,
        <ArchiveForm entity={e.kind} id={e.id} title={e.title} />,
      );
      return;
    }
    open(
      `Delete ${e.kind}?`,
      <ConfirmAction
        danger
        label="Delete"
        description={`“${e.title}” will be permanently removed from your workspace.`}
        run={() =>
          mutate(
            { action: "delete", kind: e.kind, id: e.id },
            "Record deleted.",
          )
        }
      />,
    );
  };
}
export function EntryEditor({
  kind,
  entry,
  prefill,
}: {
  kind: Kind;
  entry?: Entry;
  prefill?: Partial<Entry>;
}) {
  const { data, mutate, close } = useWork();
  const v = entry || prefill;
  const requestKey = useRef<string | null>(null);
  const inFlight = useRef(false);
  const isBusiness = ["sale", "product", "expense", "customer"].includes(kind);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [productId, setProductId] = useState(String(v?.meta?.productId || ""));
  const [qty, setQty] = useState(v?.quantity ?? 1);
  const products = data.entries.filter((e) => e.kind === "product");
  const selected = products.find((p) => p.id === productId);
  const categoryOptions =
    kind === "task"
      ? ["Personal", "Business", "Learning"]
      : kind === "expense"
        ? ["Software", "Supplies", "Contractors", "Travel", "Rent", "Other"]
        : kind === "project"
          ? ["Design", "Development", "Business", "Learning", "Personal"]
          : kind === "customer"
            ? ["Individual", "Studio", "Agency", "Business"]
            : kind === "workflow"
              ? ["Daily plan", "Stock review", "Weekly business report"]
              : [];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    requestKey.current ??= crypto.randomUUID();
    setError("");
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) || "").trim();
    try {
      const meta: Meta = { ...(v?.meta || {}) };
      if (kind === "task") meta.priority = get("priority");
      if (kind === "product") {
        meta.threshold = Number(get("threshold"));
        if (!entry && get("openingUnitCost") !== "")
          meta.openingUnitCost = rupeesToPaise(get("openingUnitCost"));
      }
      if (kind === "sale" && !productId && get("directCost") !== "")
        meta.directCostMinor = rupeesToPaise(get("directCost"));
      if (kind === "project") {
        meta.progress = Number(get("progress"));
        meta.milestones = get("milestones");
      }
      if (kind === "customer") {
        meta.email = get("email");
        meta.phone = get("phone");
      }
      if (kind === "sale") {
        meta.productId = productId;
        if (selected) meta.expectedUnitPrice = selected.amount;
        meta.customerId = get("customerId");
      }
      const fields = {
        kind,
        id: entry?.id,
        title: selected && kind === "sale" ? selected.title : get("title"),
        body: get("body"),
        category: get("category") || v?.category || "General",
        date: get("date") || v?.date || (isBusiness ? indiaDate() : day()),
        status:
          get("status") ||
          v?.status ||
          (kind === "task"
            ? "Open"
            : kind === "project"
              ? "In progress"
              : "Active"),
        amount:
          selected && kind === "sale"
            ? selected.amount * qty
            : rupeesToPaise(get("amount") || "0"),
        quantity:
          kind === "product" || kind === "sale" ? qty : (v?.quantity ?? 1),
        meta,
      };
      await mutate(
        { action: "save", entry: fields, requestId: requestKey.current },
        `${kind.charAt(0).toUpperCase() + kind.slice(1)} ${entry ? "updated" : "saved"}.`,
      );
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      {kind === "sale" && (
        <p className="field-hint">
          Post one sale line in INR, excluding GST. This records a sale in your
          ledger; it does not collect or verify payment.
        </p>
      )}
      {kind === "sale" && (
        <label>
          Product
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            <option value="">Custom service or item</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} · {p.quantity} available
              </option>
            ))}
          </select>
        </label>
      )}
      {!(kind === "sale" && selected) && (
        <label>
          {kind === "customer"
            ? "Customer or company name"
            : kind === "product"
              ? "Product name"
              : kind === "expense"
                ? "Expense description"
                : "Title"}
          <input
            name="title"
            required
            minLength={1}
            maxLength={180}
            defaultValue={v?.title || ""}
            placeholder={
              kind === "task"
                ? "What needs to get done?"
                : `Give your ${kind} a name`
            }
            autoFocus
          />
        </label>
      )}
      {kind !== "sale" && (
        <label>
          {kind === "workflow"
            ? "Workflow template"
            : kind === "customer"
              ? "Segment"
              : "Category"}
          {categoryOptions.length ? (
            <select
              name="category"
              defaultValue={v?.category || categoryOptions[0]}
            >
              {Array.from(
                new Set([
                  ...categoryOptions,
                  ...(v?.category ? [v.category] : []),
                ]),
              ).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          ) : (
            <input
              name="category"
              placeholder="e.g. Studio"
              maxLength={80}
              defaultValue={v?.category || "General"}
            />
          )}
        </label>
      )}
      {(kind === "product" || kind === "sale" || kind === "expense") && (
        <div className="form-grid">
          {!selected && (
            <label>
              {kind === "product"
                ? "Selling price, excl. GST"
                : kind === "sale"
                  ? "Sale total, excl. GST"
                  : "Amount"}{" "}
              (₹)
              <input
                type="number"
                step="0.01"
                min={kind === "product" ? 0 : 0.01}
                max={20000000}
                name="amount"
                defaultValue={v?.amount ? v.amount / 100 : ""}
                placeholder="0.00"
                required
              />
            </label>
          )}
          {kind !== "expense" && (
            <label>
              {kind === "product"
                ? entry
                  ? "Current stock"
                  : "Opening stock"
                : "Quantity"}
              <input
                type="number"
                value={qty}
                readOnly={kind === "product" && !!entry}
                min={kind === "sale" ? 1 : 0}
                max={selected ? selected.quantity : 1000000}
                onChange={(e) => setQty(Number(e.target.value))}
                required
              />
            </label>
          )}
          {kind === "product" && (
            <label>
              Low-stock alert at
              <input
                type="number"
                min="0"
                max="1000000"
                name="threshold"
                defaultValue={Number(v?.meta?.threshold ?? 5)}
                required
              />
            </label>
          )}
        </div>
      )}
      {kind === "product" && !entry && (
        <label>
          Opening acquisition cost / unit (₹)
          <input
            name="openingUnitCost"
            inputMode="decimal"
            placeholder="Leave blank if not documented"
          />
          <small>
            Used for FIFO cost of goods sold. Blank means unknown; enter 0 only
            for a documented zero cost.
          </small>
        </label>
      )}
      {kind === "product" && entry && (
        <p className="field-hint">
          Stock quantity is read-only here. Use Receive stock or Adjust stock to
          retain a movement history.
        </p>
      )}
      {kind === "sale" && !selected && (
        <label>
          Direct cost for this entire sale (₹)
          <input
            name="directCost"
            inputMode="decimal"
            placeholder="Leave blank if unknown"
          />
          <small>
            For a service, enter its documented direct delivery cost. Do not
            include operating expenses or recoverable GST.
          </small>
        </label>
      )}
      {selected && kind === "sale" && (
        <div className="soft-callout green">
          {qty} × {money(selected.amount)}
          <strong>{money(qty * selected.amount)}</strong>
        </div>
      )}
      {kind === "sale" && (
        <label>
          Customer
          <select name="customerId" defaultValue="">
            <option value="">Walk-in customer</option>
            {data.entries
              .filter((e) => e.kind === "customer")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
          </select>
        </label>
      )}
      {["task", "sale", "expense", "project"].includes(kind) && (
        <div className="form-grid">
          <label>
            {kind === "task"
              ? "Due date"
              : kind === "project"
                ? "Target date"
                : "Date"}
            <input
              type="date"
              name="date"
              required
              defaultValue={v?.date || (isBusiness ? indiaDate() : day())}
              max={isBusiness ? indiaDate() : undefined}
            />
          </label>
          {kind === "task" && (
            <label>
              Priority
              <select
                name="priority"
                defaultValue={String(v?.meta?.priority || "Medium")}
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </label>
          )}
          {kind === "project" && (
            <label>
              Status
              <select name="status" defaultValue={v?.status || "In progress"}>
                <option>Planning</option>
                <option>In progress</option>
                <option>In review</option>
                <option>Complete</option>
              </select>
            </label>
          )}
        </div>
      )}
      {kind === "customer" && (
        <div className="form-grid">
          <label>
            Email
            <input
              type="email"
              name="email"
              maxLength={254}
              defaultValue={String(v?.meta?.email || "")}
              placeholder="name@company.com"
            />
          </label>
          <label>
            Phone
            <input
              type="tel"
              name="phone"
              maxLength={30}
              defaultValue={String(v?.meta?.phone || "")}
              placeholder="+91 …"
            />
          </label>
        </div>
      )}
      {kind === "project" && (
        <>
          <label>
            Milestones <small>One per line</small>
            <textarea
              name="milestones"
              rows={3}
              maxLength={1800}
              defaultValue={String(
                v?.meta?.milestones ||
                  "Define the scope\nBuild a first draft\nReview the result",
              )}
            />
          </label>
          <label>
            Progress (%)
            <input
              type="number"
              name="progress"
              defaultValue={Number(v?.meta?.progress || 0)}
              min="0"
              max="100"
              required
            />
          </label>
        </>
      )}
      {kind !== "sale" && (
        <label>
          {kind === "note"
            ? "Content"
            : kind === "project"
              ? "Project brief"
              : kind === "workflow"
                ? "Purpose"
                : "Notes"}
          <textarea
            name="body"
            rows={kind === "note" ? 8 : 3}
            required={kind === "note"}
            maxLength={50000}
            placeholder={
              kind === "note" ? "Start writing here…" : "Add useful details…"
            }
            defaultValue={v?.body || ""}
          />
        </label>
      )}
      {kind === "workflow" && (
        <p className="field-hint">
          Manual trigger → read your workspace records → save a structured note.
          Every run asks for your approval. No external applications are
          connected.
        </p>
      )}
      {error && (
        <div className="form-error" role="alert">
          <TriangleAlert size={15} />
          {error}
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
              <Save size={15} />
              {entry
                ? "Save changes"
                : kind === "sale"
                  ? "Record sale"
                  : `Save ${kind}`}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
export function Customize() {
  const { data, mutate, close } = useWork();
  const [p, setP] = useState(data.profile.prefs);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <>
      <p className="dialog-copy">
        Choose which workspaces and widgets appear on your dashboard. Your
        records are kept when a widget is hidden.
      </p>
      {(
        [
          ["business", "Business OS", "Business overview and stock insights"],
          [
            "learning",
            "Learning Academy",
            "Courses, progress, and your daily goal",
          ],
          ["personal", "Personal AI", "Your personal assistant workspace"],
          ["showTasks", "Upcoming tasks", "Your prioritized task list"],
        ] as const
      ).map(([key, label, desc]) => (
        <Toggle
          key={key}
          checked={p[key]}
          label={label}
          description={desc}
          onChange={(v) => setP({ ...p, [key]: v })}
        />
      ))}
      {err && <p className="form-error">{err}</p>}
      <div className="form-actions">
        <button className="button secondary" onClick={close}>
          Cancel
        </button>
        <button
          className="button primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await mutate(
                { action: "preferences", prefs: p },
                "Dashboard customized.",
              );
              close();
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? (
            <Busy />
          ) : (
            <>
              Save changes
              <ArrowRight size={14} />
            </>
          )}
        </button>
      </div>
    </>
  );
}
