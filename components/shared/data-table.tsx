"use client";

import {
  type ColumnDef,
  type RowData,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * Reusable table built on TanStack Table (v9).
 *
 * Filtering, sorting and pagination are done on the server (URL search
 * parameters), so the table only needs the core row model. Columns can set
 * `meta.className` to hide less important columns on small screens.
 */

export const dataTableFeatures = tableFeatures({});
type Features = typeof dataTableFeatures;

export type DataTableColumn<TData extends RowData> = ColumnDef<
  Features,
  TData,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- TanStack's own convention for heterogeneous column value types.
  any
> & {
  meta?: { className?: string };
};

type DataTableProps<TData extends RowData> = {
  columns: DataTableColumn<TData>[];
  data: TData[];
  /** Accessible description of the table, e.g. "Customers". */
  caption: string;
  getRowId: (row: TData) => string;
};

export function DataTable<TData extends RowData>({
  columns,
  data,
  caption,
  getRowId,
}: DataTableProps<TData>) {
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId: (row) => getRowId(row),
  });

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => {
                const meta = header.column.columnDef.meta as
                  { className?: string } | undefined;
                return (
                  <TableHead key={header.id} className={meta?.className}>
                    {header.isPlaceholder ? null : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getAllCells().map((cell) => {
                const meta = cell.column.columnDef.meta as
                  { className?: string } | undefined;
                return (
                  <TableCell key={cell.id} className={meta?.className}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
