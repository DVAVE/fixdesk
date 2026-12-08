import { z } from "zod";

import { NOTICE_METHODS } from "@/features/payments/constants";
import { isTrackingToken } from "@/features/tracking/constants";
import { requiredPositiveMoneySchema } from "@/lib/money";
import { optionalText, uuidSchema } from "@/lib/validation/fields";

/**
 * Which repair a customer is paying for: the one behind a tracking link
 * (anyone holding the link) or one in their My repairs (signed in).
 */
export const paymentTargetSchema = z.discriminatedUnion("via", [
  z.object({
    via: z.literal("link"),
    token: z.string().refine(isTrackingToken, "Invalid link."),
  }),
  z.object({ via: z.literal("account"), repairJobId: uuidSchema }),
]);
export type PaymentTarget = z.infer<typeof paymentTargetSchema>;

export const startOnlinePaymentSchema = z.object({
  target: paymentTargetSchema,
  amount: requiredPositiveMoneySchema,
});

export const paymentNoticeSchema = z.object({
  method: z.enum(NOTICE_METHODS, { error: "Choose how you paid." }),
  amount: requiredPositiveMoneySchema,
  reference: z
    .string({ error: "Enter the transaction reference." })
    .trim()
    .min(2, "Enter the transaction reference from your payment message.")
    .max(60, "Must be 60 characters or fewer."),
  note: optionalText(300),
});
export type PaymentNoticeInput = z.input<typeof paymentNoticeSchema>;
export type PaymentNoticeValues = z.output<typeof paymentNoticeSchema>;

export const PAYMENT_NOTICE_FIELDS = [
  "method",
  "amount",
  "reference",
  "note",
] as const;
