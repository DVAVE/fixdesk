import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { deviceDisplayName } from "@/features/devices/constants";
import { DeviceForm } from "@/features/devices/components/device-form";
import { getDevice } from "@/features/devices/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";

export const metadata: Metadata = { title: "Edit device" };

export default async function EditDevicePage({
  params,
}: PageProps<"/devices/[deviceId]/edit">) {
  const business = await requireNavAccess("/devices");
  const { deviceId } = await params;
  const device = await getDevice(business.id, deviceId);
  if (!device) notFound();

  const backHref = `/devices/${device.id}`;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <BackLink href={backHref} label={deviceDisplayName(device)} />
      <PageHeader
        title="Edit device"
        description={`Owned by ${device.customer.full_name}`}
      />
      <Card>
        <CardContent>
          <DeviceForm
            mode="edit"
            deviceId={device.id}
            cancelHref={backHref}
            defaultValues={{
              deviceType: device.device_type,
              brand: device.brand,
              model: device.model,
              serialNumber: device.serial_number ?? "",
              colour: device.colour ?? "",
              notes: device.notes ?? "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
