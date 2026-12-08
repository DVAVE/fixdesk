import { z } from "zod";

import { optionalMoneySchema, requiredPositiveMoneySchema } from "@/lib/money";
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
  MANUAL_PAYMENT_METHODS,
  type ManualPaymentMethod,
} from "./constants";

export const recordPaymentSchema = z.object({
  repairJobId: uuidSchema,
  /** Generated per form submission; resubmits record the payment once. */
  paymentKey: uuidSchema,
  kind: z.enum(PAYMENT_KINDS, { error: "Choose what this is." }),
  method: z.enum(
    MANUAL_PAYMENT_METHODS as [ManualPaymentMethod, ...ManualPaymentMethod[]],
    {
      error: "Choose how it was paid.",
    },
  ),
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

/** Deposit needed before work starts. Blank amount = waive (owners). */
export const setDepositSchema = z.object({
  repairJobId: uuidSchema,
  amount: optionalMoneySchema,
});
export type SetDepositInput = z.input<typeof setDepositSchema>;
export type SetDepositValues = z.output<typeof setDepositSchema>;

export const confirmNoticeSchema = z.object({
  noticeId: uuidSchema,
  /** The amount actually received, when it differs from the notice. */
  amount: optionalMoneySchema,
});
export type ConfirmNoticeInput = z.input<typeof confirmNoticeSchema>;

export const rejectNoticeSchema = z.object({
  noticeId: uuidSchema,
  reason: requiredText("Tell the customer why", { min: 3, max: 300 }),
});
export type RejectNoticeInput = z.input<typeof rejectNoticeSchema>;
