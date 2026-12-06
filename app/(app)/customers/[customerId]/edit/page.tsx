import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { getCustomer } from "@/features/customers/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";

export const metadata: Metadata = { title: "Edit customer" };

export default async function EditCustomerPage({
  params,
}: PageProps<"/customers/[customerId]/edit">) {
  const business = await requireNavAccess("/customers");
  const { customerId } = await params;
  const customer = await getCustomer(business.id, customerId);
  if (!customer) notFound();

  const backHref = `/customers/${customer.id}`;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <BackLink href={backHref} label={customer.full_name} />
      <PageHeader title="Edit customer" />
      <Card>
        <CardContent>
          <CustomerForm
            mode="edit"
            customerId={customer.id}
            cancelHref={backHref}
            defaultValues={{
              fullName: customer.full_name,
              phone: customer.phone,
              email: customer.email ?? "",
              notes: customer.notes ?? "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
