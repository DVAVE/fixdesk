import { z } from "zod";

import { PAYABLE_METHODS } from "@/features/payments/constants";
import { optionalText } from "@/lib/validation/fields";

/** Limits mirror the CHECK constraints on public.business_payment_methods. */
const optionalBounded = (label: string, max: number) =>
  optionalText(max).refine(
    (value) => value === undefined || value.length >= 2,
    `${label} must be at least 2 characters.`,
  );

export const paymentMethodDetailsSchema = z
  .object({
    method: z.enum(PAYABLE_METHODS, { error: "Choose a payment option." }),
    accountName: z
      .string({ error: "Enter the account name." })
      .trim()
      .min(2, "Enter the name customers will see when paying.")
      .max(120, "Must be 120 characters or fewer."),
    accountNumber: z
      .string({ error: "Enter the number." })
      .trim()
      .min(2, "Enter the number or merchant code.")
      .max(60, "Must be 60 characters or fewer."),
    bankName: optionalBounded("Bank name", 80),
    branch: optionalBounded("Branch", 80),
    instructions: optionalText(300),
  })
  .refine((value) => value.method !== "bank_transfer" || !!value.bankName, {
    path: ["bankName"],
    message: "Enter the bank name.",
  });
export type PaymentMethodDetailsInput = z.input<
  typeof paymentMethodDetailsSchema
>;
export type PaymentMethodDetailsValues = z.output<
  typeof paymentMethodDetailsSchema
>;
export const PAYMENT_METHOD_DETAILS_FIELDS = [
  "accountName",
  "accountNumber",
  "bankName",
  "branch",
  "instructions",
] as const;

export const PESEPAY_INTEGRATION_KEY_PATTERN = /^[A-Za-z0-9-]{8,100}$/;
export const PESEPAY_ENCRYPTION_KEY_PATTERN = /^[ -~]{32}$/;

/** Keys are optional after the first save (blank keeps the stored ones). */
export const pesepaySettingsSchema = z.object({
  enabled: z.boolean(),
  integrationKey: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined)
    .refine(
      (value) =>
        value === undefined || PESEPAY_INTEGRATION_KEY_PATTERN.test(value),
      "This doesn't look like a Pesepay integration key (letters, numbers and dashes).",
    ),
  encryptionKey: z
    .string()
    .optional()
    .transform((value) => value?.trim() || undefined)
    .refine(
      (value) =>
        value === undefined || PESEPAY_ENCRYPTION_KEY_PATTERN.test(value),
      "The encryption key must be exactly 32 characters.",
    ),
});
export type PesepaySettingsInput = z.input<typeof pesepaySettingsSchema>;
export type PesepaySettingsValues = z.output<typeof pesepaySettingsSchema>;
export const PESEPAY_SETTINGS_FIELDS = [
  "integrationKey",
  "encryptionKey",
] as const;
