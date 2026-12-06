"use client";

import Link from "next/link";

import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import {
  PartsRequestStatusBadge,
  QuoteStatusBadge,
} from "@/features/parts/components/status-badges";
import { partsDeviceName } from "@/features/parts/constants";
import { formatDate } from "@/lib/format";

import type { SupplierRequestRow } from "../queries";

const columns: DataTableColumn<SupplierRequestRow>[] = [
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
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {formatDate(row.original.received_at)}
        </span>
      </div>
    ),
  },
  {
    id: "part",
    header: "Part",
    accessorFn: (row) => row.part_name,
    cell: ({ row }) => {
      const device = partsDeviceName(row.original);
      return (
        <div className="grid max-w-xs gap-0.5">
          <span className="font-medium">
            {row.original.part_name}
            {row.original.quantity && row.original.quantity > 1
              ? ` × ${row.original.quantity}`
              : ""}
          </span>
          <span className="line-clamp-1 text-xs text-muted-foreground">
            {[device, row.original.category_name].filter(Boolean).join(" · ")}
          </span>
        </div>
      );
    },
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
    id: "neededBy",
    header: "Needed by",
    accessorFn: (row) => row.needed_by,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {formatDate(row.original.needed_by)}
      </span>
    ),
    meta: { className: "hidden lg:table-cell" },
  },
  {
    id: "quote",
    header: "Your quotation",
    accessorFn: (row) => row.quote_status,
    cell: ({ row }) =>
      row.original.status &&
      row.original.status !== "open" &&
      !row.original.quote_status ? (
        <PartsRequestStatusBadge status={row.original.status} />
      ) : (
        <QuoteStatusBadge status={row.original.quote_status} />
      ),
  },
];

export function SupplierRequestsTable({
  rows,
}: {
  rows: SupplierRequestRow[];
}) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      caption="Parts requests sent to you"
      getRowId={(row) => row.id ?? ""}
    />
  );
}
