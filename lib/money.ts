import { z } from "zod";

import { Constants, type Enums } from "@/types/database";

/**
 * Money handling.
 *
 * Amounts are stored as numeric(12,2) in Postgres and are never calculated
 * with floating-point numbers in the app. In forms they stay decimal strings
 * ("25.50"), validated against the same precision as the database column.
 *
 * When a value is sent to Postgres it goes over JSON. For an amount with at
 * most 10 integer digits and 2 decimals, Number(value) serialises back to
 * exactly the same decimal text, and Postgres parses that text directly as
 * numeric, so no rounding occurs. No arithmetic is done on the value in
 * between. Totals and balances are calculated in the database
 * (public.repair_balances).
 */

export type CurrencyCode = Enums<"currency_code">;

export const CURRENCY_CODES = Constants.public.Enums.currency_code;

export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  USD: "US dollar (USD)",
  ZWG: "Zimbabwe Gold (ZiG)",
};

/** Up to 10 integer digits and 2 decimal places: numeric(12,2). */
export const MONEY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;

export const currencySchema = z.enum(CURRENCY_CODES, {
  error: "Choose a currency.",
});

/** Optional non-negative amount. Accepts "1,250.50" and outputs "1250.50". */
export const optionalMoneySchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value.replace(/[,\s]/g, "") : undefined))
  .pipe(
    z
      .string()
      .regex(MONEY_PATTERN, "Enter an amount like 25 or 25.50.")
      .optional(),
  );

/** Required amount greater than zero (e.g. a quoted price). */
export const requiredPositiveMoneySchema = z
  .string({ error: "Enter an amount." })
  .trim()
  .min(1, "Enter an amount.")
  .transform((value) => value.replace(/[,\s]/g, ""))
  .pipe(
    z
      .string()
      .regex(MONEY_PATTERN, "Enter an amount like 25 or 25.50.")
      // Any non-zero digit means the amount is above zero (no float maths).
      .refine((value) => /[1-9]/.test(value), "The amount must be above zero."),
  );

/** Converts a validated decimal string for the database (see note above). */
export function moneyForDatabase(value: string): number {
  if (!MONEY_PATTERN.test(value)) {
    throw new Error("moneyForDatabase received an unvalidated amount.");
  }
  return Number(value);
}

// BigInt() calls rather than literals: the TypeScript target is ES2017.
const CENTS_PER_UNIT = BigInt(100);

/**
 * Exact amount in cents from the decimal text Postgres returns ("45.5" or
 * "45.50" → 4550). Used only to compare, sort and preview amounts; stored
 * totals are always calculated by Postgres.
 */
export function amountToCents(amount: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!match) throw new Error("amountToCents received an invalid amount.");
  return (
    BigInt(match[1]!) * CENTS_PER_UNIT + BigInt((match[2] ?? "").padEnd(2, "0"))
  );
}

/**
 * Exact amount × whole quantity as decimal text ("21.5" × 3 → "64.50"), for
 * previews in forms. The stored total is always calculated by Postgres.
 */
export function multiplyAmount(amount: string, quantity: number): string {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error("multiplyAmount needs a whole, non-negative quantity.");
  }
  const total = amountToCents(amount) * BigInt(quantity);
  const whole = total / CENTS_PER_UNIT;
  const fraction = (total % CENTS_PER_UNIT).toString().padStart(2, "0");
  return `${whole}.${fraction}`;
}

/**
 * How much of `required` is still unpaid after `paid` ("50" − "20" →
 * "30.00"), or null when nothing is left. Exact (cents as BigInt). `paid`
 * may be negative after refunds.
 */
export function amountRemaining(required: string, paid: string): string | null {
  const paidCents = paid.trim().startsWith("-")
    ? -amountToCents(paid.trim().slice(1))
    : amountToCents(paid);
  const left = amountToCents(required) - paidCents;
  if (left <= BigInt(0)) return null;
  const whole = left / CENTS_PER_UNIT;
  const fraction = (left % CENTS_PER_UNIT).toString().padStart(2, "0");
  return `${whole}.${fraction}`;
}

const amountFormatter = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an amount for display, e.g. "USD 1,250.50". Accepts the decimal
 * text returned by Postgres (select estimate_amount::text).
 */
export function formatMoney(
  amount: string | null | undefined,
  currency: CurrencyCode,
): string | null {
  if (amount === null || amount === undefined || amount === "") return null;
  // Intl formats decimal strings exactly (no float conversion).
  const formatted = amountFormatter.format(amount as Intl.StringNumericLiteral);
  return `${currency} ${formatted}`;
}
