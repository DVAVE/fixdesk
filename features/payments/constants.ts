import { Constants, type Enums } from "@/types/database";

export type PaymentKind = Enums<"payment_kind">;
export type PaymentMethod = Enums<"payment_method">;

export const PAYMENT_KINDS = Constants.public.Enums.payment_kind;
export const PAYMENT_METHODS = Constants.public.Enums.payment_method;

export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  deposit: "Deposit",
  payment: "Payment",
  refund: "Refund",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  ecocash: "EcoCash",
  onemoney: "OneMoney",
  innbucks: "InnBucks",
  zipit: "ZIPIT",
  card: "Card",
  bank_transfer: "Bank transfer",
  other: "Other",
  omari: "O'mari",
  pesepay: "Pesepay (online)",
};

/**
 * Methods staff can record by hand. Pesepay payments are recorded by the
 * server only, after Pesepay confirms them.
 */
export type ManualPaymentMethod = Exclude<PaymentMethod, "pesepay">;
export const MANUAL_PAYMENT_METHODS = PAYMENT_METHODS.filter(
  (method): method is ManualPaymentMethod => method !== "pesepay",
);

/** Methods a shop can publish account details for (customers pay to them). */
export const PAYABLE_METHODS = [
  "ecocash",
  "onemoney",
  "innbucks",
  "omari",
  "bank_transfer",
] as const satisfies readonly PaymentMethod[];
export type PayableMethod = (typeof PAYABLE_METHODS)[number];

export function isPayableMethod(value: unknown): value is PayableMethod {
  return (PAYABLE_METHODS as readonly unknown[]).includes(value);
}

/** Methods a customer can report a payment with ("I've paid"). */
export const NOTICE_METHODS = [
  ...PAYABLE_METHODS,
  "pesepay",
] as const satisfies readonly PaymentMethod[];
export type NoticeMethod = (typeof NOTICE_METHODS)[number];

/** Limits mirror the CHECK constraints on public.payments. */
export const MAX_PAYMENT_REFERENCE_LENGTH = 60;
export const MAX_PAYMENT_NOTES_LENGTH = 500;
export const MIN_VOID_REASON_LENGTH = 3;
export const MAX_VOID_REASON_LENGTH = 300;

export function isPaymentKind(value: unknown): value is PaymentKind {
  return (PAYMENT_KINDS as readonly unknown[]).includes(value);
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return (PAYMENT_METHODS as readonly unknown[]).includes(value);
}
