import { z } from "zod";

import { requiredPositiveMoneySchema } from "@/lib/money";
import {
  optionalText,
  requiredText,
  uuidSchema,
} from "@/lib/validation/fields";

import {
  MAX_PAYMENT_NOTES_LENGTH,
  MAX_PAYMENT_REFERENCE_LENGTH,
  MAX_VOID_REASON_LENGTH,
  MIN_VOID_REASON_LENGTH,
  PAYMENT_KINDS,
  PAYMENT_METHODS,
} from "./constants";

export const recordPaymentSchema = z.object({
  repairJobId: uuidSchema,
  /** Generated per form submission; resubmits record the payment once. */
  paymentKey: uuidSchema,
  kind: z.enum(PAYMENT_KINDS, { error: "Choose what this is." }),
  method: z.enum(PAYMENT_METHODS, { error: "Choose how it was paid." }),
  amount: requiredPositiveMoneySchema,
  reference: optionalText(MAX_PAYMENT_REFERENCE_LENGTH),
  notes: optionalText(MAX_PAYMENT_NOTES_LENGTH),
});

export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;
export type RecordPaymentValues = z.output<typeof recordPaymentSchema>;

/** Form fields that can show a server-side field error. */
export const RECORD_PAYMENT_FIELDS = [
  "kind",
  "method",
  "amount",
  "reference",
  "notes",
] as const;

export const voidPaymentSchema = z.object({
  paymentId: uuidSchema,
  reason: requiredText("Say why this payment is being voided", {
    min: MIN_VOID_REASON_LENGTH,
    max: MAX_VOID_REASON_LENGTH,
  }),
});

export type VoidPaymentInput = z.input<typeof voidPaymentSchema>;
