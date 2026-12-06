import { Smartphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { ListSearch } from "@/components/shared/list-search";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { DevicesTable } from "@/features/devices/components/devices-table";
import { listDevices } from "@/features/devices/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { normaliseSearchTerm, parsePage } from "@/lib/search";

export const metadata: Metadata = { title: "Devices" };

export default async function DevicesPage({
  searchParams,
}: PageProps<"/devices">) {
  const business = await requireNavAccess("/devices");
  const params = await searchParams;
  const search = normaliseSearchTerm(params.q);
  const page = parsePage(params.page);

  const { rows, total } = await listDevices({
    businessId: business.id,
    search,
    page,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Devices"
        description="Every device recorded for your customers. Add devices from a customer's page or during repair intake."
      />

      <ListSearch
        action="/devices"
        defaultValue={search}
        placeholder="Search by brand, model, IMEI or customer"
        label="Search devices"
        hasFilters={Boolean(search)}
      />

      {rows.length > 0 ? (
        <DevicesTable rows={rows} />
      ) : search ? (
        <EmptyState
          icon={Smartphone}
          title="No matching devices"
          description={`No devices match "${search}".`}
        />
      ) : total === 0 ? (
        <EmptyState
          icon={Smartphone}
          title="No devices yet"
          description="Devices are added when you record a repair or from a customer's page."
          action={
            <Button asChild>
              <Link href="/repairs/new">New repair</Link>
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Smartphone}
          title="Nothing on this page"
          description="This page is past the end of the list."
          action={
            <Button asChild variant="outline">
              <Link href="/devices">Back to the first page</Link>
            </Button>
          }
        />
      )}

      <Pagination
        basePath="/devices"
        params={{ q: search || undefined }}
        page={page}
        total={total}
        noun={{ singular: "device", plural: "devices" }}
      />
    </div>
  );
}
