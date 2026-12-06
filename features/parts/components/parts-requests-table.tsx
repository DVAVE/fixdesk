"use client";

import Link from "next/link";

import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { formatDate } from "@/lib/format";

import { partsDeviceName } from "../constants";
import type { PartsRequestListRow } from "../queries";
import { PartsRequestStatusBadge } from "./status-badges";

const columns: DataTableColumn<PartsRequestListRow>[] = [
  {
    id: "reference",
    header: "Reference",
    accessorFn: (row) => row.reference,
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <Link
          href={`/parts-requests/${row.original.id}`}
          className="font-mono font-medium whitespace-nowrap text-foreground hover:text-primary hover:underline"
        >
          {row.original.reference}
        </Link>
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {formatDate(row.original.created_at)}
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
    id: "repair",
    header: "Repair",
    accessorFn: (row) => row.repair_reference,
    cell: ({ row }) =>
      row.original.repair_reference && row.original.repair_job_id ? (
        <Link
          href={`/repairs/${row.original.repair_job_id}`}
          className="font-mono text-sm whitespace-nowrap hover:text-primary hover:underline"
        >
          {row.original.repair_reference}
        </Link>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
    meta: { className: "hidden lg:table-cell" },
  },
  {
    id: "quotes",
    header: "Quotations",
    accessorFn: (row) => row.quote_count,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {row.original.quote_count ?? 0}
        <span className="text-muted-foreground">
          {" "}
          from {row.original.recipient_count ?? 0}{" "}
          {row.original.recipient_count === 1 ? "supplier" : "suppliers"}
        </span>
      </span>
    ),
    meta: { className: "hidden md:table-cell" },
  },
  {
    id: "status",
    header: "Status",
    accessorFn: (row) => row.status,
    cell: ({ row }) =>
      row.original.status ? (
        <PartsRequestStatusBadge status={row.original.status} />
      ) : null,
  },
];

export function PartsRequestsTable({ rows }: { rows: PartsRequestListRow[] }) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      caption="Parts requests"
      getRowId={(row) => row.id ?? ""}
    />
  );
}
