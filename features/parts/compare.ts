import { amountToCents, type CurrencyCode } from "@/lib/money";

/**
 * Quotation comparison rules (pure functions, unit-tested).
 *
 * Prices in different currencies are never compared with each other: there
 * is no exchange rate in the system, so "lowest price" is decided per
 * currency.
 */

export type QuoteSort = "price" | "speed" | "warranty";

export const QUOTE_SORT_LABELS: Record<QuoteSort, string> = {
  price: "Lowest price",
  speed: "Fastest",
  warranty: "Longest warranty",
};

export function isQuoteSort(value: string | undefined): value is QuoteSort {
  return value === "price" || value === "speed" || value === "warranty";
}

export type ComparableQuote = {
  id: string;
  status: string;
  currency: CurrencyCode;
  unit_price_text: string | null;
  available_in_days: number;
  warranty_days: number | null;
  submitted_at: string;
};

const ZERO = BigInt(0);

const cents = (quote: ComparableQuote) =>
  quote.unit_price_text === null ? ZERO : amountToCents(quote.unit_price_text);

function byPrice(a: ComparableQuote, b: ComparableQuote): number {
  if (a.currency !== b.currency) return a.currency < b.currency ? -1 : 1;
  const diff = cents(a) - cents(b);
  return diff < ZERO ? -1 : diff > ZERO ? 1 : 0;
}

/** Sorted copy; ties fall back to unit price, then earliest submission. */
export function sortQuotes<T extends ComparableQuote>(
  quotes: readonly T[],
  sort: QuoteSort,
): T[] {
  return [...quotes].sort((a, b) => {
    const primary =
      sort === "speed"
        ? a.available_in_days - b.available_in_days
        : sort === "warranty"
          ? (b.warranty_days ?? 0) - (a.warranty_days ?? 0)
          : 0;
    return (
      primary || byPrice(a, b) || a.submitted_at.localeCompare(b.submitted_at)
    );
  });
}

/**
 * IDs of the lowest unit price among live quotations in each currency (unit
 * price, so a supplier offering fewer units does not look cheaper), and of
 * the fastest overall. Highlights are only given when there is something to
 * compare (at least two live quotations).
 */
export function quoteHighlights(quotes: readonly ComparableQuote[]): {
  lowestPrice: Set<string>;
  fastest: Set<string>;
} {
  const live = quotes.filter((q) => q.status === "submitted");
  const lowestPrice = new Set<string>();
  const fastest = new Set<string>();
  if (live.length < 2) return { lowestPrice, fastest };

  const byCurrency = new Map<CurrencyCode, ComparableQuote[]>();
  for (const quote of live) {
    byCurrency.set(quote.currency, [
      ...(byCurrency.get(quote.currency) ?? []),
      quote,
    ]);
  }
  for (const group of byCurrency.values()) {
    if (group.length < 2) continue;
    const min = group.reduce(
      (best, q) => (cents(q) < best ? cents(q) : best),
      cents(group[0]!),
    );
    for (const quote of group)
      if (cents(quote) === min) lowestPrice.add(quote.id);
  }

  const minDays = Math.min(...live.map((q) => q.available_in_days));
  const allSame = live.every((q) => q.available_in_days === minDays);
  if (!allSame) {
    for (const quote of live)
      if (quote.available_in_days === minDays) fastest.add(quote.id);
  }

  return { lowestPrice, fastest };
}
