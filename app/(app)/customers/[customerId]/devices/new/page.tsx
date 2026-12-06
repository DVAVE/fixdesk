import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getCustomer } from "@/features/customers/queries";
import { DeviceForm } from "@/features/devices/components/device-form";
import { requireNavAccess } from "@/lib/auth/nav-access";

export const metadata: Metadata = { title: "Add device" };

export default async function NewDevicePage({
  params,
}: PageProps<"/customers/[customerId]/devices/new">) {
  const business = await requireNavAccess("/customers");
  const { customerId } = await params;
  const customer = await getCustomer(business.id, customerId);
  if (!customer) notFound();

  const backHref = `/customers/${customer.id}`;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <BackLink href={backHref} label={customer.full_name} />
      <PageHeader
        title="Add device"
        description={`For ${customer.full_name}`}
      />
      <Card>
        <CardContent>
          <DeviceForm
            mode="create"
            customerId={customer.id}
            cancelHref={backHref}
          />
        </CardContent>
      </Card>
    </div>
  );
}
