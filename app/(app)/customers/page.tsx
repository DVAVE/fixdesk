import { Plus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { ListSearch } from "@/components/shared/list-search";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { CustomersTable } from "@/features/customers/components/customers-table";
import { listCustomers } from "@/features/customers/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { normaliseSearchTerm, parsePage } from "@/lib/search";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({
  searchParams,
}: PageProps<"/customers">) {
  const business = await requireNavAccess("/customers");
  const params = await searchParams;
  const search = normaliseSearchTerm(params.q);
  const page = parsePage(params.page);

  const { rows, total } = await listCustomers({
    businessId: business.id,
    search,
    page,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="People who bring devices in for repair."
        actions={
          <Button asChild>
            <Link href="/customers/new">
              <Plus aria-hidden="true" />
              New customer
            </Link>
          </Button>
        }
      />

      <ListSearch
        action="/customers"
        defaultValue={search}
        placeholder="Search by name, phone or email"
        label="Search customers"
        hasFilters={Boolean(search)}
      />

      {rows.length > 0 ? (
        <CustomersTable rows={rows} />
      ) : search ? (
        <EmptyState
          icon={Users}
          title="No matching customers"
          description={`No customers match "${search}". Check the spelling or search by phone number.`}
        />
      ) : total === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers yet"
          description="Add your first customer, or create a repair and add the customer as part of intake."
          action={
            <Button asChild>
              <Link href="/customers/new">
                <Plus aria-hidden="true" />
                New customer
              </Link>
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Users}
          title="Nothing on this page"
          description="This page is past the end of the list."
          action={
            <Button asChild variant="outline">
              <Link href="/customers">Back to the first page</Link>
            </Button>
          }
        />
      )}

      <Pagination
        basePath="/customers"
        params={{ q: search || undefined }}
        page={page}
        total={total}
        noun={{ singular: "customer", plural: "customers" }}
      />
    </div>
  );
}
