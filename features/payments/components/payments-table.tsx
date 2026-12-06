"use client";

import Link from "next/link";

import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { formatDateTime } from "@/lib/format";
import { type CurrencyCode, formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { PAYMENT_METHOD_LABELS } from "../constants";
import type { PaymentListRow } from "../queries";
import { PaymentKindBadge, VoidedBadge } from "./payment-badges";

const columns: DataTableColumn<PaymentListRow>[] = [
  {
    id: "recorded_at",
    header: "Date",
    accessorFn: (row) => row.recorded_at,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {formatDateTime(row.original.recorded_at)}
      </span>
    ),
  },
  {
    id: "repair",
    header: "Repair",
    accessorFn: (row) => row.repair_reference,
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <Link
          href={`/repairs/${row.original.repair_job_id}`}
          className="font-mono font-medium whitespace-nowrap text-foreground hover:text-primary hover:underline"
        >
          {row.original.repair_reference}
        </Link>
        <span className="text-xs text-muted-foreground">
          {row.original.customer_name}
        </span>
      </div>
    ),
  },
  {
    id: "kind",
    header: "Type",
    accessorFn: (row) => row.kind,
    cell: ({ row }) =>
      row.original.kind ? (
        <div className="flex flex-wrap gap-1">
          <PaymentKindBadge kind={row.original.kind} />
          {row.original.voided_at ? <VoidedBadge /> : null}
        </div>
      ) : null,
  },
  {
    id: "method",
    header: "Method",
    accessorFn: (row) => row.method,
    meta: { className: "hidden md:table-cell" },
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <span>
          {row.original.method
            ? PAYMENT_METHOD_LABELS[row.original.method]
            : ""}
        </span>
        {row.original.reference ? (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.reference}
          </span>
        ) : null}
      </div>
    ),
  },
  {
    id: "recorded_by",
    header: "Recorded by",
    accessorFn: (row) => row.recorded_by_name,
    meta: { className: "hidden lg:table-cell" },
    cell: ({ row }) => row.original.recorded_by_name || "Team member",
  },
  {
    id: "amount",
    header: () => <span className="block text-right">Amount</span>,
    accessorFn: (row) => row.amount_text,
    cell: ({ row }) => (
      <span
        className={cn(
          "block text-right font-medium whitespace-nowrap tabular-nums",
          row.original.voided_at && "text-muted-foreground line-through",
        )}
      >
        {row.original.kind === "refund" ? "− " : ""}
        {formatMoney(
          row.original.amount_text,
          (row.original.currency ?? "USD") as CurrencyCode,
        )}
      </span>
    ),
  },
];

export function PaymentsTable({ rows }: { rows: PaymentListRow[] }) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      caption="Payments, newest first"
      getRowId={(row) => row.id ?? ""}
    />
  );
}
