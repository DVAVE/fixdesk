import { ClipboardList, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { ListSearch } from "@/components/shared/list-search";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { listPartsCategories } from "@/features/parts/queries";
import { SupplierRequestsTable } from "@/features/suppliers/components/supplier-requests-table";
import {
  countSupplierCategories,
  listSupplierRequests,
  type SupplierRequestFilter,
} from "@/features/suppliers/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { firstParam, normaliseSearchTerm, parsePage } from "@/lib/search";

export const metadata: Metadata = { title: "Open requests" };

const DEFAULT_FILTER: SupplierRequestFilter = "open";

export default async function SupplierRequestsPage({
  searchParams,
}: PageProps<"/supplier/requests">) {
  const supplier = await requireNavAccess("/supplier/requests");
  const params = await searchParams;
  const search = normaliseSearchTerm(params.q);
  const filter: SupplierRequestFilter =
    firstParam(params.show) === "all" ? "all" : DEFAULT_FILTER;
  const page = parsePage(params.page);

  const [categories, categoryCount] = await Promise.all([
    listPartsCategories(),
    countSupplierCategories(supplier.id),
  ]);
  const categoryParam = firstParam(params.category);
  const categoryId = categories.some((c) => c.id === categoryParam)
    ? categoryParam
    : undefined;

  const { rows, total } = await listSupplierRequests({
    supplierId: supplier.id,
    search,
    filter,
    categoryId,
    page,
  });

  const filtered =
    Boolean(search) || filter !== DEFAULT_FILTER || Boolean(categoryId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Open requests"
        description="Parts requests repair businesses have sent to you. Open one to send a quotation."
      />

      {categoryCount === 0 ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertDescription>
            <span>
              You have not chosen any parts categories, so repair businesses
              cannot find you.{" "}
              <Link
                href="/supplier/profile"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Choose your categories
              </Link>
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      <ListSearch
        action="/supplier/requests"
        defaultValue={search}
        placeholder="Search by reference, part, device or business"
        label="Search requests"
        hasFilters={filtered}
      >
        <div className="sm:w-48">
          <NativeSelect
            name="category"
            defaultValue={categoryId ?? ""}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="sm:w-44">
          <NativeSelect
            name="show"
            defaultValue={filter}
            aria-label="Which requests"
          >
            <option value="open">Open requests</option>
            <option value="all">All requests</option>
          </NativeSelect>
        </div>
      </ListSearch>

      {rows.length > 0 ? (
        <SupplierRequestsTable rows={rows} />
      ) : filtered ? (
        <EmptyState
          icon={ClipboardList}
          title="No matching requests"
          description="No requests match these filters."
          action={
            <Button asChild variant="outline">
              <Link href="/supplier/requests?show=all">Show all requests</Link>
            </Button>
          }
        />
      ) : total === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No open requests"
          description="When a repair business sends you a parts request in one of your categories, it appears here."
          action={
            <Button asChild variant="outline">
              <Link href="/supplier/profile">Check your categories</Link>
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="Nothing on this page"
          description="This page is past the end of the list."
          action={
            <Button asChild variant="outline">
              <Link href="/supplier/requests">Back to the first page</Link>
            </Button>
          }
        />
      )}

      <Pagination
        basePath="/supplier/requests"
        params={{
          q: search || undefined,
          category: categoryId,
          show: filter === DEFAULT_FILTER ? undefined : filter,
        }}
        page={page}
        total={total}
        noun={{ singular: "request", plural: "requests" }}
      />
    </div>
  );
}
