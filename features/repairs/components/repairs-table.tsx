"use client";

import Link from "next/link";

import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { deviceDisplayName } from "@/features/devices/constants";
import { formatDate, formatPhone } from "@/lib/format";

import type { RepairListRow } from "../queries";
import { RepairStatusBadge } from "./repair-status-badge";

const columns: DataTableColumn<RepairListRow>[] = [
  {
    id: "reference",
    header: "Reference",
    accessorFn: (row) => row.reference,
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <Link
          href={`/repairs/${row.original.id}`}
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
    id: "device",
    header: "Device and fault",
    accessorFn: (row) => row.reported_fault,
    cell: ({ row }) => (
      <div className="grid max-w-xs gap-0.5">
        <span className="font-medium">
          {deviceDisplayName({
            brand: row.original.device_brand,
            model: row.original.device_model,
          })}
        </span>
        <span className="line-clamp-1 text-xs text-muted-foreground">
          {row.original.reported_fault}
        </span>
      </div>
    ),
  },
  {
    id: "customer",
    header: "Customer",
    accessorFn: (row) => row.customer_name,
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <span>{row.original.customer_name}</span>
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {formatPhone(row.original.customer_phone)}
        </span>
      </div>
    ),
    meta: { className: "hidden md:table-cell" },
  },
  {
    id: "status",
    header: "Status",
    accessorFn: (row) => row.status,
    cell: ({ row }) =>
      row.original.status ? (
        <RepairStatusBadge status={row.original.status} />
      ) : null,
  },
  {
    id: "promised",
    header: "Promised",
    accessorFn: (row) => row.promised_at,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {formatDate(row.original.promised_at)}
      </span>
    ),
    meta: { className: "hidden lg:table-cell" },
  },
];

export function RepairsTable({ rows }: { rows: RepairListRow[] }) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      caption="Repairs"
      getRowId={(row) => row.id ?? ""}
    />
  );
}
