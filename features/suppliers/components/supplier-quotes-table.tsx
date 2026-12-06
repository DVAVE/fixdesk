"use client";

import Link from "next/link";

import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { QuoteStatusBadge } from "@/features/parts/components/status-badges";
import { partsDeviceName } from "@/features/parts/constants";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";

import type { SupplierQuoteRow } from "../queries";

/** The quotation's outcome, taking a cancelled request into account. */
function outcome(row: SupplierQuoteRow) {
  if (row.status === "cancelled" && row.quote_status === "submitted") {
    return (
      <span className="text-xs text-muted-foreground">Request cancelled</span>
    );
  }
  return <QuoteStatusBadge status={row.quote_status} />;
}

const columns: DataTableColumn<SupplierQuoteRow>[] = [
  {
    id: "reference",
    header: "Request",
    accessorFn: (row) => row.reference,
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <Link
          href={`/supplier/requests/${row.original.id}`}
          className="font-mono font-medium whitespace-nowrap text-foreground hover:text-primary hover:underline"
        >
          {row.original.reference}
        </Link>
        <span className="line-clamp-1 max-w-xs text-xs text-muted-foreground">
          {[row.original.part_name, partsDeviceName(row.original)]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
    ),
  },
  {
    id: "business",
    header: "Repair business",
    accessorFn: (row) => row.business_name,
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <span>{row.original.business_name}</span>
        <span className="text-xs text-muted-foreground">
          {row.original.business_city}
        </span>
      </div>
    ),
    meta: { className: "hidden md:table-cell" },
  },
  {
    id: "total",
    header: "Total",
    accessorFn: (row) => row.quote_total_text,
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {row.original.quote_currency
          ? formatMoney(
              row.original.quote_total_text,
              row.original.quote_currency,
            )
          : "—"}
      </span>
    ),
  },
  {
    id: "outcome",
    header: "Status",
    accessorFn: (row) => row.quote_status,
    cell: ({ row }) => outcome(row.original),
  },
  {
    id: "updated",
    header: "Last change",
    accessorFn: (row) => row.quote_updated_at,
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground">
        {formatDateTime(row.original.quote_updated_at)}
      </span>
    ),
    meta: { className: "hidden lg:table-cell" },
  },
];

export function SupplierQuotesTable({ rows }: { rows: SupplierQuoteRow[] }) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      caption="Your quotations"
      getRowId={(row) => row.quote_id ?? row.id ?? ""}
    />
  );
}
