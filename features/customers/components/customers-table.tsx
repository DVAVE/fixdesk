"use client";

import Link from "next/link";

import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table";
import { formatDate, formatPhone } from "@/lib/format";

import type { CustomerListRow } from "../queries";

const columns: DataTableColumn<CustomerListRow>[] = [
  {
    id: "name",
    header: "Name",
    accessorFn: (row) => row.full_name,
    cell: ({ row }) => (
      <Link
        href={`/customers/${row.original.id}`}
        className="font-medium text-foreground hover:text-primary hover:underline"
      >
        {row.original.full_name}
      </Link>
    ),
  },
  {
    id: "phone",
    header: "Phone",
    accessorFn: (row) => row.phone,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {formatPhone(row.original.phone)}
      </span>
    ),
  },
  {
    id: "email",
    header: "Email",
    accessorFn: (row) => row.email,
    cell: ({ row }) => row.original.email ?? "—",
    meta: { className: "hidden md:table-cell" },
  },
  {
    id: "created",
    header: "Added",
    accessorFn: (row) => row.created_at,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {formatDate(row.original.created_at)}
      </span>
    ),
    meta: { className: "hidden lg:table-cell" },
  },
];

export function CustomersTable({ rows }: { rows: CustomerListRow[] }) {
  return (
    <DataTable
      columns={columns}
      data={rows}
      caption="Customers"
      getRowId={(row) => row.id}
    />
  );
}
