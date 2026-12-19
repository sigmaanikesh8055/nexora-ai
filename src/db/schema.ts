import { sql } from "drizzle-orm";
import {
  pgTable,
  bigint,
  check,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  uniqueIndex,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";
import type { Preferences, Meta, Lesson } from "@/lib/types";
import { defaults } from "@/lib/types";
import type {
  EvidencePack,
  AnswerBlock,
  ActionDraft,
} from "@/lib/intelligence";
const created = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  recoveryHash: text("recovery_hash").notNull(),
  googleSub: text("google_sub"),
  role: text("role").notNull().default("user"),
  demo: boolean("is_demo").notNull().default(false),
  createdAt: created(),
}, (t) => [uniqueIndex("users_google_sub_unique").on(t.googleSub)]);
const owner = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
export const profiles = pgTable("profiles", {
  userId: owner().primaryKey(),
  name: text("name").notNull(),
  profession: text("profession").notNull().default(""),
  organization: text("organization").notNull().default(""),
  prefs: jsonb("preferences").$type<Preferences>().notNull().default(defaults),
});
export const sessions = pgTable(
  "sessions",
  {
    hash: text("token_hash").primaryKey(),
    userId: owner(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);
export const businesses = pgTable("businesses", {
  userId: owner().primaryKey(),
  name: text("name").notNull(),
  currency: text("currency").notNull().default("INR"),
});
const recordTable = <N extends string>(name: N) =>
  pgTable(
    name,
    {
      id: text("id").primaryKey(),
      userId: owner(),
      title: text("title").notNull(),
      body: text("body").notNull().default(""),
      category: text("category").notNull().default("General"),
      amount: integer("amount_minor").notNull().default(0),
      quantity: integer("quantity").notNull().default(1),
      status: text("status").notNull().default("Active"),
      date: text("record_date").notNull(),
      meta: jsonb("metadata").$type<Meta>().notNull().default({}),
      createdAt: created(),
    },
    (t) => [index(`${name}_owner_date_idx`).on(t.userId, t.date)],
  );
export const tasks = recordTable("tasks");
export const notes = recordTable("notes");
export const projects = recordTable("projects");
export const products = recordTable("products");
export const sales = recordTable("sales");
export const expenses = recordTable("expenses");
export const customers = recordTable("customers");
export const workflows = recordTable("workflows");
export const tables = {
  task: tasks,
  note: notes,
  project: projects,
  product: products,
  sale: sales,
  expense: expenses,
  customer: customers,
  workflow: workflows,
};
export const inventoryLog = pgTable("inventory_movements", {
  id: text("id").primaryKey(),
  userId: owner(),
  productId: text("product_id").notNull(),
  change: integer("quantity_change").notNull(),
  movementType: text("movement_type").notNull().default("legacy"),
  referenceId: text("reference_id"),
  businessDate: text("business_date"),
  beforeQty: integer("before_quantity"),
  afterQty: integer("after_quantity"),
  productName: text("product_name"),
  reason: text("reason").notNull(),
  createdAt: created(),
});
// Business records are owner-only. Product/supplier history is retained by archiving, not deletion.
export const suppliers = pgTable(
  "business_suppliers",
  {
    id: text("id").primaryKey(),
    userId: owner(),
    name: text("name").notNull(),
    contact: text("contact").notNull().default(""),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    notes: text("notes").notNull().default(""),
    status: text("status").notNull().default("Active"),
    createdAt: created(),
  },
  (t) => [index("suppliers_owner_name_idx").on(t.userId, t.name)],
);
export const purchases = pgTable(
  "stock_purchases",
  {
    id: text("id").primaryKey(),
    userId: owner(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    productName: text("product_name").notNull(),
    supplierName: text("supplier_name").notNull(),
    reference: text("supplier_reference").notNull(),
    referenceKey: text("normalized_reference").notNull(),
    quantity: integer("quantity").notNull(),
    unitCost: integer("unit_cost_minor").notNull(),
    amount: integer("amount_minor").notNull(),
    date: text("business_date").notNull(),
    notes: text("notes").notNull().default(""),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("purchase_supplier_line_uniq").on(
      t.userId,
      t.supplierId,
      t.referenceKey,
      t.productId,
    ),
    index("purchases_owner_date_idx").on(t.userId, t.date),
    check(
      "purchase_amount_valid",
      sql`${t.quantity}>0 and ${t.unitCost}>=0 and ${t.amount}::bigint=${t.quantity}::bigint*${t.unitCost}`,
    ),
  ],
);
export const costLots = pgTable(
  "inventory_cost_lots",
  {
    id: text("id").primaryKey(),
    userId: owner(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    source: text("source_type").notNull(),
    sourceId: text("source_id").notNull(),
    quantity: integer("received_quantity").notNull(),
    remaining: integer("remaining_quantity").notNull(),
    unitCost: integer("unit_cost_minor"),
    date: text("business_date").notNull(),
    createdAt: created(),
  },
  (t) => [
    index("cost_lots_fifo_idx").on(t.userId, t.productId, t.date, t.createdAt),
    check(
      "lot_balance_valid",
      sql`${t.quantity}>0 and ${t.remaining} between 0 and ${t.quantity} and (${t.unitCost} is null or ${t.unitCost}>=0)`,
    ),
  ],
);
export const saleCosts = pgTable(
  "sale_cost_snapshots",
  {
    saleId: text("sale_id")
      .primaryKey()
      .references(() => sales.id, { onDelete: "cascade" }),
    userId: owner(),
    productId: text("product_id").references(() => products.id),
    customerId: text("customer_id").references(() => customers.id),
    knownCost: bigint("known_cost_minor", { mode: "number" }).notNull(),
    unknownUnits: integer("unknown_cost_units").notNull(),
    createdAt: created(),
  },
  (t) => [
    index("sale_cost_owner_sku_idx").on(t.userId, t.productId),
    check(
      "cost_snapshot_valid",
      sql`${t.knownCost}>=0 and ${t.unknownUnits}>=0`,
    ),
  ],
);
export const allocations = pgTable(
  "sale_fifo_allocations",
  {
    id: text("id").primaryKey(),
    userId: owner(),
    saleId: text("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    lotId: text("lot_id")
      .notNull()
      .references(() => costLots.id),
    quantity: integer("quantity").notNull(),
    returned: integer("returned_quantity").notNull().default(0),
    unitCost: integer("unit_cost_minor"),
    position: integer("position").notNull(),
  },
  (t) => [
    index("allocations_owner_sale_idx").on(t.userId, t.saleId),
    check(
      "allocation_units_valid",
      sql`${t.quantity}>0 and ${t.returned} between 0 and ${t.quantity}`,
    ),
  ],
);
export const saleCredits = pgTable(
  "sale_credits",
  {
    id: text("id").primaryKey(),
    userId: owner(),
    saleId: text("sale_id")
      .notNull()
      .references(() => sales.id),
    type: text("credit_type").notNull(),
    recoverCost: boolean("recover_cost").notNull().default(true),
    title: text("item_snapshot").notNull(),
    productId: text("product_id"),
    customerId: text("customer_id"),
    quantity: integer("quantity").notNull(),
    amount: integer("amount_minor").notNull(),
    knownCost: bigint("known_cogs_reversal_minor", {
      mode: "number",
    }).notNull(),
    unknownUnits: integer("unknown_cost_units").notNull(),
    date: text("business_date").notNull(),
    reason: text("reason").notNull(),
    createdAt: created(),
  },
  (t) => [
    index("credits_owner_sale_idx").on(t.userId, t.saleId),
    index("credits_owner_date_idx").on(t.userId, t.date),
    check(
      "credit_amount_valid",
      sql`${t.quantity}>0 and ${t.amount}>=0 and ${t.knownCost}>=0 and ${t.unknownUnits} between 0 and ${t.quantity} and ${t.type} in ('return','cancellation')`,
    ),
  ],
);
export const businessCommands = pgTable(
  "business_command_receipts",
  {
    id: text("command_key").notNull(),
    userId: owner(),
    digest: text("intent_digest").notNull(),
    event: text("event_type").notNull(),
    entity: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    date: text("business_date").notNull(),
    details: jsonb("audit_details").$type<Meta>().notNull().default({}),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    index("business_audit_owner_time_idx").on(t.userId, t.createdAt),
  ],
);
export const courses = pgTable("courses", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  description: text("description").notNull(),
  color: text("color").notNull(),
  icon: text("icon").notNull(),
  project: text("project").notNull(),
  published: boolean("published").notNull().default(true),
});
export const lessons = pgTable("lessons", {
  id: text("id").primaryKey(),
  courseId: text("course_id")
    .references(() => courses.id, { onDelete: "cascade" })
    .notNull(),
  position: integer("position").notNull(),
  content: jsonb("content").$type<Lesson>().notNull(),
});
export const enrollments = pgTable(
  "enrollments",
  {
    userId: owner(),
    courseId: text("course_id")
      .references(() => courses.id, { onDelete: "cascade" })
      .notNull(),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.courseId] })],
);
export const completions = pgTable(
  "lesson_assessments",
  {
    userId: owner(),
    lessonId: text("lesson_id")
      .references(() => lessons.id, { onDelete: "cascade" })
      .notNull(),
    courseId: text("course_id").notNull(),
    answer: integer("answer").notNull(),
    submission: text("practical_submission").notNull(),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
);
export const conversations = pgTable(
  "conversations",
  {
    id: text("id").primaryKey(),
    userId: owner(),
    title: text("title").notNull(),
    scope: text("scope").notNull(),
    createdAt: created(),
  },
  (t) => [index("conversations_owner_idx").on(t.userId)],
);
export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    userId: owner(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    content: text("content").notNull(),
    mode: text("mode").notNull(),
    createdAt: created(),
  },
  (t) => [index("messages_thread_idx").on(t.userId, t.conversationId)],
);
// Optional sidecar: historical messages remain readable without a detail row.
export const intelligenceResponses = pgTable(
  "intelligence_responses",
  {
    messageId: text("message_id")
      .primaryKey()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: owner(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userMessageId: text("user_message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    snapshot: jsonb("evidence_snapshot").$type<EvidencePack>().notNull(),
    blocks: jsonb("answer_blocks").$type<AnswerBlock[]>().notNull(),
    draft: jsonb("action_draft").$type<ActionDraft>(),
    reviewKey: text("review_key"),
    approval: text("approval_state").notNull().default("none"),
    resultId: text("created_record_id"),
    expiresAt: timestamp("approval_expires_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [
    index("intelligence_owned_thread_idx").on(
      t.userId,
      t.conversationId,
      t.createdAt,
    ),
  ],
);
export const usage = pgTable(
  "ai_usage",
  {
    id: text("id").primaryKey(),
    userId: owner(),
    mode: text("mode").notNull(),
    inputTokens: integer("input_tokens"),
    requestState: text("request_state").notNull().default("completed"),
    metering: text("metering").notNull().default("legacy"),
    outputTokens: integer("output_tokens"),
    createdAt: created(),
  },
  (t) => [index("ai_usage_user_idx").on(t.userId, t.createdAt)],
);
export const plans = pgTable("plans", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  monthly: integer("monthly_price_minor").notNull(),
  limit: integer("request_limit").notNull(),
  features: jsonb("features").$type<string[]>().notNull(),
});
export const subscriptions = pgTable("subscriptions", {
  userId: owner().primaryKey(),
  planId: text("plan_id")
    .notNull()
    .references(() => plans.id),
  provider: text("provider"),
  providerReference: text("provider_reference"),
  createdAt: created(),
});
export const support = pgTable("support_requests", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("Open"),
  createdAt: created(),
});
export const discussions = pgTable("discussions", {
  id: text("id").primaryKey(),
  userId: owner(),
  courseId: text("course_id").notNull(),
  author: text("author").notNull(),
  body: text("body").notNull(),
  createdAt: created(),
});
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull().default(1),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("rate_window_idx").on(t.key)],
);
