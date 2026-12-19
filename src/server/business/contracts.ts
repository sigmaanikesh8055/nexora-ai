import "server-only";
import { z } from "zod";
import { indiaDate } from "@/lib/business";
const id = z.string().trim().min(1).max(100);
const title = z.string().trim().min(1, "Enter a name.").max(180);
const note = z.string().trim().max(3000).default("");
const reason = z
  .string()
  .trim()
  .min(5, "Provide a reason of at least five characters.")
  .max(500);
export const businessDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid business date.")
  .refine(
    (d) =>
      Number.isFinite(Date.parse(d)) &&
      new Date(d).toISOString().slice(0, 10) === d &&
      d >= "1900-01-01" &&
      d <= indiaDate(),
    "Use a valid date no later than today in India.",
  );
const units = z.number().int().min(0).max(1000000);
const quantity = units.min(1);
const amount = z.number().int().min(0).max(2000000000);
const contactEmail = z
  .union([z.string().trim().email().max(254), z.literal("")])
  .default("");
const phone = z
  .string()
  .trim()
  .max(30)
  .regex(/^[+\d\s().-]*$/, "Enter a valid phone number.")
  .default("");
export const commandSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("product.save"),
      id: id.optional(),
      title,
      category: z.string().trim().min(1).max(80),
      body: note,
      price: amount,
      quantity: units,
      threshold: units,
      openingUnitCost: amount.nullable().default(null),
    })
    .strict(),
  z
    .object({
      type: z.literal("customer.save"),
      id: id.optional(),
      title,
      category: z.string().trim().max(80).default("Individual"),
      body: note,
      email: contactEmail,
      phone,
    })
    .strict(),
  z
    .object({
      type: z.literal("supplier.save"),
      id: id.optional(),
      name: title,
      contact: z.string().trim().max(120).default(""),
      email: contactEmail,
      phone,
      notes: note,
    })
    .strict(),
  z
    .object({
      type: z.literal("purchase.receive"),
      productId: id,
      supplierId: id,
      quantity,
      unitCost: amount,
      reference: z
        .string()
        .trim()
        .min(1, "Enter the supplier bill or delivery reference.")
        .max(90),
      date: businessDate,
      notes: note,
    })
    .strict(),
  z
    .object({
      type: z.literal("stock.count"),
      productId: id,
      expectedQuantity: units,
      newQuantity: units,
      unitCost: amount.nullable().default(null),
      reason,
      date: businessDate,
    })
    .strict(),
  z
    .object({
      type: z.literal("sale.record"),
      title,
      productId: id.nullable().default(null),
      customerId: id.nullable().default(null),
      quantity,
      amount,
      directCost: amount.nullable().default(null),
      expectedUnitPrice: amount.optional(),
      category: z.string().trim().max(80).default("Sales"),
      date: businessDate,
    })
    .strict(),
  z
    .object({
      type: z.literal("sale.reverse"),
      saleId: id,
      kind: z.enum(["return", "cancellation"]),
      recoverCost: z.boolean().default(true),
      quantity,
      reason,
      date: businessDate,
      confirmed: z.literal(true),
    })
    .strict(),
  z
    .object({
      type: z.literal("expense.save"),
      id: id.optional(),
      title,
      amount: amount.positive(),
      category: z.string().trim().min(1).max(80),
      body: note,
      date: businessDate,
    })
    .strict(),
  z
    .object({
      type: z.literal("record.archive"),
      entity: z.enum(["product", "supplier", "customer", "expense"]),
      id,
      reason,
      confirmed: z.literal(true),
    })
    .strict(),
  z
    .object({
      type: z.literal("order.status"),
      saleId: id,
      status: z.enum(["Recorded", "Processing", "Fulfilled"]),
    })
    .strict(),
]);
export type BusinessCommand = z.infer<typeof commandSchema>;
