import { type PayableMethod } from "@/features/payments/constants";

/**
 * How each manual payment option is presented to customers. Colours are a
 * recognisable tint per option (a monogram, not a copy of any logo), so the
 * choices are easy to tell apart at a glance on a small phone screen.
 */
export const PAYMENT_OPTION_DISPLAY: Record<
  PayableMethod,
  {
    name: string;
    monogram: string;
    kind: string;
    /** Label for the number customers send money to. */
    numberLabel: string;
    /** Monogram badge colours. */
    badgeClassName: string;
    /** Selected-tile ring/background. */
    selectedClassName: string;
  }
> = {
  ecocash: {
    name: "EcoCash",
    monogram: "EC",
    kind: "Mobile money",
    numberLabel: "EcoCash number / merchant code",
    badgeClassName: "bg-blue-600 text-white",
    selectedClassName: "border-blue-600 bg-blue-50 dark:bg-blue-950/40",
  },
  onemoney: {
    name: "OneMoney",
    monogram: "OM",
    kind: "Mobile money",
    numberLabel: "OneMoney number / merchant code",
    badgeClassName: "bg-orange-500 text-white",
    selectedClassName: "border-orange-500 bg-orange-50 dark:bg-orange-950/40",
  },
  innbucks: {
    name: "InnBucks",
    monogram: "IB",
    kind: "Mobile wallet",
    numberLabel: "InnBucks number / merchant code",
    badgeClassName: "bg-rose-600 text-white",
    selectedClassName: "border-rose-600 bg-rose-50 dark:bg-rose-950/40",
  },
  omari: {
    name: "O'mari",
    monogram: "O'",
    kind: "Mobile wallet",
    numberLabel: "O'mari number / merchant code",
    badgeClassName: "bg-emerald-600 text-white",
    selectedClassName:
      "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40",
  },
  bank_transfer: {
    name: "Bank transfer",
    monogram: "BK",
    kind: "Bank / ZIPIT",
    numberLabel: "Account number",
    badgeClassName: "bg-slate-700 text-white",
    selectedClassName: "border-slate-700 bg-slate-50 dark:bg-slate-900/60",
  },
};

/** Where the "Back to your repair" button on the Pesepay return page goes. */
export const PAY_RETURN_STORAGE_KEY = "fixdesk:pay-return";

/** True when a decimal amount is above zero (no float maths). */
export function isPositiveAmount(amount: string | null | undefined): boolean {
  return !!amount && !amount.startsWith("-") && /[1-9]/.test(amount);
}
