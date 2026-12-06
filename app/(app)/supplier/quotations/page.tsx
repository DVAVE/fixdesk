import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { ListSearch } from "@/components/shared/list-search";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import {
  isSupplierQuoteStatus,
  SUPPLIER_QUOTE_STATUS_LABELS,
  SUPPLIER_QUOTE_STATUSES,
  type SupplierQuoteStatus,
} from "@/features/parts/constants";
import { SupplierQuotesTable } from "@/features/suppliers/components/supplier-quotes-table";
import { listSupplierQuotes } from "@/features/suppliers/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { firstParam, normaliseSearchTerm, parsePage } from "@/lib/search";

export const metadata: Metadata = { title: "My quotations" };

export default async function SupplierQuotationsPage({
  searchParams,
}: PageProps<"/supplier/quotations">) {
  const supplier = await requireNavAccess("/supplier/quotations");
  const params = await searchParams;
  const search = normaliseSearchTerm(params.q);
  const statusParam = firstParam(params.status);
  const status: SupplierQuoteStatus | "all" = isSupplierQuoteStatus(statusParam)
    ? statusParam
    : "all";
  const page = parsePage(params.page);

  const { rows, total } = await listSupplierQuotes({
    supplierId: supplier.id,
    search,
    status,
    page,
  });
  const filtered = Boolean(search) || status !== "all";

  return (
    <div className="space-y-6">
      <PageHeader
        title="My quotations"
        description="Every quotation you have sent and what happened to it."
      />

      <ListSearch
        action="/supplier/quotations"
        defaultValue={search}
        placeholder="Search by reference, part, device or business"
        label="Search quotations"
        hasFilters={filtered}
      >
        <div className="sm:w-48">
          <NativeSelect
            name="status"
            defaultValue={status}
            aria-label="Filter by status"
          >
            <option value="all">All quotations</option>
            {SUPPLIER_QUOTE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {SUPPLIER_QUOTE_STATUS_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </ListSearch>

      {rows.length > 0 ? (
        <SupplierQuotesTable rows={rows} />
      ) : filtered ? (
        <EmptyState
          icon={FileText}
          title="No matching quotations"
          description="No quotations match these filters."
          action={
            <Button asChild variant="outline">
              <Link href="/supplier/quotations">Show all quotations</Link>
            </Button>
          }
        />
      ) : total === 0 ? (
        <EmptyState
          icon={FileText}
          title="No quotations yet"
          description="Open a request sent to you and send a quotation. It will be listed here with its outcome."
          action={
            <Button asChild>
              <Link href="/supplier/requests">View open requests</Link>
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={FileText}
          title="Nothing on this page"
          description="This page is past the end of the list."
          action={
            <Button asChild variant="outline">
              <Link href="/supplier/quotations">Back to the first page</Link>
            </Button>
          }
        />
      )}

      <Pagination
        basePath="/supplier/quotations"
        params={{
          q: search || undefined,
          status: status === "all" ? undefined : status,
        }}
        page={page}
        total={total}
        noun={{ singular: "quotation", plural: "quotations" }}
      />
    </div>
  );
}
