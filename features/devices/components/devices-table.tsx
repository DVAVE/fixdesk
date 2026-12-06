"use client";

import Link from "next/link";

import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { formatPhone } from "@/lib/format";

import { DEVICE_TYPE_LABELS, deviceDisplayName } from "../constants";
import type { DeviceListRow } from "../queries";

const columns: DataTableColumn<DeviceListRow>[] = [
  {
    id: "device",
    header: "Device",
    accessorFn: (row) => deviceDisplayName(row),
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <Link
          href={`/devices/${row.original.id}`}
          className="font-medium text-foreground hover:text-primary hover:underline"
        >
          {deviceDisplayName(row.original)}
        </Link>
        <span className="text-xs text-muted-foreground">
          {row.original.device_type
            ? DEVICE_TYPE_LABELS[row.original.device_type]
            : ""}
          {row.original.colour ? ` · ${row.original.colour}` : ""}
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
        <Link
          href={`/customers/${row.original.customer_id}`}
          className="hover:text-primary hover:underline"
        >
          {row.original.customer_name}
        </Link>
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {formatPhone(row.original.customer_phone)}
        </span>
      </div>
    ),
  },
  {
    id: "serial",
    header: "IMEI / serial",
    accessorFn: (row) => row.serial_number,
    cell: ({ row }) => (
      <span className="font-mono text-xs">
        {row.original.serial_number ?? "—"}
      </span>
    ),
    meta: { className: "hidden md:table-cell" },
  },
];

export function DevicesTable({ rows }: { rows: DeviceListRow[] }) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      caption="Devices"
      getRowId={(row) => row.id ?? ""}
    />
  );
}
