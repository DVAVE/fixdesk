import { z } from "zod";

import { registerOrganisationSchema } from "@/features/onboarding/schemas";
import { todayInZimbabwe } from "@/lib/format";
import { currencySchema, requiredPositiveMoneySchema } from "@/lib/money";
import {
  optionalDateSchema,
  optionalInteger,
  optionalText,
  optionalUuidSchema,
  requiredInteger,
  requiredText,
  uuidSchema,
} from "@/lib/validation/fields";

import {
  MAX_AVAILABLE_IN_DAYS,
  MAX_QUANTITY,
  MAX_RECIPIENTS,
  MAX_SUPPLIER_CATEGORIES,
  MAX_WARRANTY_DAYS,
  PART_CONDITIONS,
} from "./constants";

/**
 * Parts-sourcing input schemas. Limits mirror the database constraints.
 *
 * Forms send their raw string values to the server, which parses them again
 * with the same schema (integers and amounts are converted there).
 */

const supplierIdsSchema = z
  .array(uuidSchema, { error: "Choose at least one supplier." })
  .min(1, "Choose at least one supplier.")
  .max(MAX_RECIPIENTS, `Choose at most ${MAX_RECIPIENTS} suppliers.`);

const quantitySchema = requiredInteger("Enter the quantity", {
  min: 1,
  max: MAX_QUANTITY,
});

// -----------------------------------------------------------------------------
// Parts request (repair business)
// -----------------------------------------------------------------------------

export const partsRequestSchema = z.object({
  /** Generated once per form; makes double submits create one request. */
  requestKey: uuidSchema,
  repairJobId: optionalUuidSchema,
  categoryId: z
    .string({ error: "Choose a parts category." })
    .trim()
    .min(1, "Choose a parts category.")
    .pipe(uuidSchema),
  partName: requiredText("Enter the part you need", { min: 2, max: 120 }),
  deviceMake: optionalText(60),
  deviceModel: optionalText(80),
  description: optionalText(1000),
  quantity: quantitySchema,
  preferredCondition: z
    .union([z.literal(""), z.enum(PART_CONDITIONS)], {
      error: "Choose a condition.",
    })
    .optional()
    .transform((value) => (value ? value : undefined)),
  neededBy: optionalDateSchema.refine(
    (value) => value === undefined || value >= todayInZimbabwe(),
    "Choose today or a later date.",
  ),
  supplierIds: supplierIdsSchema,
});

export type PartsRequestInput = z.input<typeof partsRequestSchema>;
export type PartsRequestValues = z.output<typeof partsRequestSchema>;

export const PARTS_REQUEST_FIELDS = [
  "repairJobId",
  "categoryId",
  "partName",
  "deviceMake",
  "deviceModel",
  "description",
  "quantity",
  "preferredCondition",
  "neededBy",
  "supplierIds",
] as const;

export const addRecipientsSchema = z.object({
  partsRequestId: uuidSchema,
  supplierIds: supplierIdsSchema,
});

export const acceptQuoteSchema = z.object({
  quoteId: uuidSchema,
  expectedRevision: z.number().int().min(1),
});

// -----------------------------------------------------------------------------
// Quotation (supplier)
// -----------------------------------------------------------------------------

export const quoteSchema = z.object({
  partsRequestId: uuidSchema,
  unitPrice: requiredPositiveMoneySchema,
  currency: currencySchema,
  quantity: quantitySchema,
  partCondition: z.enum(PART_CONDITIONS, {
    error: "Choose the part's condition.",
  }),
  availableInDays: requiredInteger(
    "Enter how many days until the part is ready (0 if in stock)",
    { min: 0, max: MAX_AVAILABLE_IN_DAYS },
  ),
  warrantyDays: optionalInteger({ min: 0, max: MAX_WARRANTY_DAYS }),
  notes: optionalText(1000),
});

export type QuoteInput = z.input<typeof quoteSchema>;
export type QuoteValues = z.output<typeof quoteSchema>;

export const QUOTE_FIELDS = [
  "unitPrice",
  "currency",
  "quantity",
  "partCondition",
  "availableInDays",
  "warrantyDays",
  "notes",
] as const;

// -----------------------------------------------------------------------------
// Supplier profile
// -----------------------------------------------------------------------------

export const supplierProfileSchema = registerOrganisationSchema
  .omit({ kind: true })
  .extend({
    deliversNationwide: z.boolean(),
    categoryIds: z
      .array(uuidSchema)
      .max(
        MAX_SUPPLIER_CATEGORIES,
        `Choose at most ${MAX_SUPPLIER_CATEGORIES} categories.`,
      ),
  });

export type SupplierProfileInput = z.input<typeof supplierProfileSchema>;
export type SupplierProfileValues = z.output<typeof supplierProfileSchema>;

export const SUPPLIER_PROFILE_FIELDS = [
  "name",
  "phone",
  "city",
  "address",
  "email",
  "contactPerson",
  "deliversNationwide",
  "categoryIds",
] as const;
