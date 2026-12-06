import { Package, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { ListSearch } from "@/components/shared/list-search";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { PartsRequestsTable } from "@/features/parts/components/parts-requests-table";
import {
  isPartsRequestStatus,
  PARTS_REQUEST_STATUS_LABELS,
  PARTS_REQUEST_STATUSES,
} from "@/features/parts/constants";
import {
  listPartsRequests,
  type PartsRequestStatusFilter,
} from "@/features/parts/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { firstParam, normaliseSearchTerm, parsePage } from "@/lib/search";

export const metadata: Metadata = { title: "Parts requests" };

const DEFAULT_FILTER: PartsRequestStatusFilter = "open";

function parseStatusFilter(
  value: string | undefined,
): PartsRequestStatusFilter {
  if (value === "all") return value;
  return isPartsRequestStatus(value) ? value : DEFAULT_FILTER;
}

export default async function PartsRequestsPage({
  searchParams,
}: PageProps<"/parts-requests">) {
  const business = await requireNavAccess("/parts-requests");
  const params = await searchParams;
  const search = normaliseSearchTerm(params.q);
  const status = parseStatusFilter(firstParam(params.status));
  const page = parsePage(params.page);

  const { rows, total } = await listPartsRequests({
    businessId: business.id,
    search,
    status,
    page,
  });

  const filtered = Boolean(search) || status !== DEFAULT_FILTER;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Parts requests"
        description="Ask suppliers for parts and compare their quotations."
        actions={
          <Button asChild>
            <Link href="/parts-requests/new">
              <Plus aria-hidden="true" />
              New request
            </Link>
          </Button>
        }
      />

      <ListSearch
        action="/parts-requests"
        defaultValue={search}
        placeholder="Search by reference, part, device or repair"
        label="Search parts requests"
        hasFilters={filtered}
      >
        <div className="sm:w-56">
          <NativeSelect
            name="status"
            defaultValue={status}
            aria-label="Filter by status"
          >
            {PARTS_REQUEST_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value === "open"
                  ? "Open requests"
                  : PARTS_REQUEST_STATUS_LABELS[value]}
              </option>
            ))}
            <option value="all">All requests</option>
          </NativeSelect>
        </div>
      </ListSearch>

      {rows.length > 0 ? (
        <PartsRequestsTable rows={rows} />
      ) : filtered ? (
        <EmptyState
          icon={Package}
          title="No matching requests"
          description="No parts requests match these filters. Try another status or search term."
          action={
            <Button asChild variant="outline">
              <Link href="/parts-requests?status=all">Show all requests</Link>
            </Button>
          }
        />
      ) : total === 0 ? (
        <EmptyState
          icon={Package}
          title="No open parts requests"
          description="When a repair needs a part, send a request to the suppliers who stock it and compare their quotations here."
          action={
            <Button asChild>
              <Link href="/parts-requests/new">
                <Plus aria-hidden="true" />
                New request
              </Link>
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Package}
          title="Nothing on this page"
          description="This page is past the end of the list."
          action={
            <Button asChild variant="outline">
              <Link href="/parts-requests">Back to the first page</Link>
            </Button>
          }
        />
      )}

      <Pagination
        basePath="/parts-requests"
        params={{
          q: search || undefined,
          status: status === DEFAULT_FILTER ? undefined : status,
        }}
        page={page}
        total={total}
        noun={{ singular: "request", plural: "requests" }}
      />
    </div>
  );
}
