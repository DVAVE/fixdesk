import { z } from "zod";

import { Constants } from "@/types/database";

/**
 * Shapes of public.business_report() and public.supplier_report().
 * Parsed, never cast. Money stays decimal text all the way to the screen.
 */

const currency = z.enum(Constants.public.Enums.currency_code);
const count = z.number().int().nonnegative();
const amount = z.string().regex(/^-?\d+(\.\d+)?$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const businessReportSchema = z.object({
  from: isoDate,
  to: isoDate,
  repairs: z.object({
    received: count,
    completed: count,
    collected: count,
    avg_turnaround_hours: amount.nullable(),
  }),
  cancelled: count,
  open_by_status: z.partialRecord(
    z.enum(Constants.public.Enums.repair_status),
    count,
  ),
  overdue: count,
  outstanding: z.array(z.object({ currency, amount, repairs: count })),
  pending_notices: count,
  money: z.array(
    z.object({
      currency,
      received: amount,
      refunded: amount,
      net: amount,
      count,
    }),
  ),
  money_by_method: z.array(
    z.object({
      currency,
      method: z.enum(Constants.public.Enums.payment_method),
      net: amount,
      count,
    }),
  ),
  top_brands: z.array(z.object({ brand: z.string(), count })),
  daily: z.array(z.object({ day: isoDate, received: count, completed: count })),
  parts: z.object({
    requests: count,
    quotes: count,
    accepted: count,
    open: count,
  }),
});

export type BusinessReport = z.infer<typeof businessReportSchema>;
export type MoneyTotal = BusinessReport["money"][number];

export const supplierReportSchema = z.object({
  from: isoDate,
  to: isoDate,
  requests_received: count,
  quotes_sent: count,
  quotes_won: count,
  quotes_not_selected: count,
  won_value: z.array(z.object({ currency, amount })),
  awaiting_quote: count,
});

export type SupplierReport = z.infer<typeof supplierReportSchema>;
