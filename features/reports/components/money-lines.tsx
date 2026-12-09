import { type CurrencyCode, formatMoney } from "@/lib/money";

/**
 * Amounts per currency, one per line (USD and ZiG are never added
 * together). Shows `empty` when there is nothing.
 */
export function MoneyLines({
  amounts,
  empty = "USD 0.00",
}: {
  amounts: { currency: CurrencyCode; amount: string }[];
  empty?: string;
}) {
  if (amounts.length === 0) return <span>{empty}</span>;
  return (
    <span className="grid gap-0.5">
      {amounts.map((line) => (
        <span key={line.currency}>
          {formatMoney(line.amount, line.currency)}
        </span>
      ))}
    </span>
  );
}
