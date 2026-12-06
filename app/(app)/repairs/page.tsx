import { Plus, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { ListSearch } from "@/components/shared/list-search";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { RepairsTable } from "@/features/repairs/components/repairs-table";
import {
  listRepairs,
  type RepairStatusFilter,
} from "@/features/repairs/queries";
import {
  isRepairStatus,
  REPAIR_STATUS_LABELS,
  REPAIR_STATUSES,
} from "@/features/repairs/status";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { firstParam, normaliseSearchTerm, parsePage } from "@/lib/search";

export const metadata: Metadata = { title: "Repairs" };

const DEFAULT_FILTER: RepairStatusFilter = "open";

function parseStatusFilter(value: string | undefined): RepairStatusFilter {
  if (value === "all" || value === "open") return value;
  return isRepairStatus(value) ? value : DEFAULT_FILTER;
}

export default async function RepairsPage({
  searchParams,
}: PageProps<"/repairs">) {
  const business = await requireNavAccess("/repairs");
  const params = await searchParams;
  const search = normaliseSearchTerm(params.q);
  const status = parseStatusFilter(firstParam(params.status));
  const page = parsePage(params.page);

  const { rows, total } = await listRepairs({
    businessId: business.id,
    search,
    status,
    page,
  });

  const filtered = Boolean(search) || status !== DEFAULT_FILTER;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Repairs"
        description="Repair jobs from intake to collection."
        actions={
          <Button asChild>
            <Link href="/repairs/new">
              <Plus aria-hidden="true" />
              New repair
            </Link>
          </Button>
        }
      />

      <ListSearch
        action="/repairs"
        defaultValue={search}
        placeholder="Search by reference, customer, phone or device"
        label="Search repairs"
        hasFilters={filtered}
      >
        <div className="sm:w-56">
          <NativeSelect
            name="status"
            defaultValue={status}
            aria-label="Filter by status"
          >
            <option value="open">Open repairs</option>
            <option value="all">All repairs</option>
            {REPAIR_STATUSES.map((value) => (
              <option key={value} value={value}>
                {REPAIR_STATUS_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </ListSearch>

      {rows.length > 0 ? (
        <RepairsTable rows={rows} />
      ) : filtered ? (
        <EmptyState
          icon={Wrench}
          title="No matching repairs"
          description="No repairs match these filters. Try another status or search term."
          action={
            <Button asChild variant="outline">
              <Link href="/repairs?status=all">Show all repairs</Link>
            </Button>
          }
        />
      ) : total === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No open repairs"
          description="When a customer brings in a device, record it here. Each repair gets a unique reference."
          action={
            <Button asChild>
              <Link href="/repairs/new">
                <Plus aria-hidden="true" />
                New repair
              </Link>
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Wrench}
          title="Nothing on this page"
          description="This page is past the end of the list."
          action={
            <Button asChild variant="outline">
              <Link href="/repairs">Back to the first page</Link>
            </Button>
          }
        />
      )}

      <Pagination
        basePath="/repairs"
        params={{
          q: search || undefined,
          status: status === DEFAULT_FILTER ? undefined : status,
        }}
        page={page}
        total={total}
        noun={{ singular: "repair", plural: "repairs" }}
      />
    </div>
  );
}
