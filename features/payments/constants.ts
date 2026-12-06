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
};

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
