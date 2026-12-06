import type { Metadata } from "next";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import { getCustomer } from "@/features/customers/queries";
import { RepairIntakeForm } from "@/features/repairs/components/repair-intake-form";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { firstParam } from "@/lib/search";

export const metadata: Metadata = { title: "New repair" };

/**
 * Repair intake. Opening it from a customer or device page pre-selects them
 * (?customer=…&device=…); the IDs are only used to look records up through
 * RLS, so another business's IDs simply find nothing.
 */
export default async function NewRepairPage({
  searchParams,
}: PageProps<"/repairs/new">) {
  const business = await requireNavAccess("/repairs");
  const params = await searchParams;
  const customerParam = firstParam(params.customer);
  const deviceParam = firstParam(params.device);

  const customer = customerParam
    ? await getCustomer(business.id, customerParam)
    : null;
  const initialDeviceId =
    customer && customer.devices.some((device) => device.id === deviceParam)
      ? deviceParam
      : undefined;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <BackLink href="/repairs" label="Repairs" />
      <PageHeader
        title="New repair"
        description="Record the device and fault. A unique reference is assigned when you save."
      />
      <RepairIntakeForm
        initialCustomer={
          customer
            ? {
                id: customer.id,
                full_name: customer.full_name,
                phone: customer.phone,
              }
            : undefined
        }
        initialDevices={customer?.devices}
        initialDeviceId={initialDeviceId}
      />
    </div>
  );
}
