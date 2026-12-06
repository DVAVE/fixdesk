import { Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DEVICE_TYPE_LABELS,
  deviceDisplayName,
} from "@/features/devices/constants";
import { getDevice } from "@/features/devices/queries";
import { RepairStatusBadge } from "@/features/repairs/components/repair-status-badge";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { formatDate, formatPhone } from "@/lib/format";

export const metadata: Metadata = { title: "Device" };

export default async function DevicePage({
  params,
}: PageProps<"/devices/[deviceId]">) {
  const business = await requireNavAccess("/devices");
  const { deviceId } = await params;
  const device = await getDevice(business.id, deviceId);
  if (!device) notFound();

  const customer = device.customer;

  return (
    <div className="space-y-6">
      <BackLink href="/devices" label="Devices" />
      <PageHeader
        title={deviceDisplayName(device)}
        description={DEVICE_TYPE_LABELS[device.device_type]}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/devices/${device.id}/edit`}>
                <Pencil aria-hidden="true" />
                Edit
              </Link>
            </Button>
            <Button asChild>
              <Link
                href={`/repairs/new?customer=${customer.id}&device=${device.id}`}
              >
                <Plus aria-hidden="true" />
                New repair
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm">
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Owner</dt>
                <dd>
                  <Link
                    href={`/customers/${customer.id}`}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {customer.full_name}
                  </Link>
                  <span className="block text-muted-foreground">
                    {formatPhone(customer.phone)}
                  </span>
                </dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">IMEI or serial number</dt>
                <dd className="font-mono">{device.serial_number ?? "—"}</dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Colour</dt>
                <dd>{device.colour ?? "—"}</dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Notes</dt>
                <dd className="whitespace-pre-line">{device.notes ?? "—"}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Repair history</CardTitle>
            <CardDescription>
              {device.repairs.length === 0
                ? "This device has not been repaired yet."
                : "Most recent first."}
            </CardDescription>
          </CardHeader>
          {device.repairs.length > 0 ? (
            <CardContent>
              <ul className="divide-y">
                {device.repairs.map((repair) => (
                  <li key={repair.id}>
                    <Link
                      href={`/repairs/${repair.id}`}
                      className="-mx-2 flex flex-col gap-2 rounded-md px-2 py-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex-row sm:items-center"
                    >
                      <span className="grid flex-1 gap-0.5">
                        <span className="font-mono text-sm font-medium">
                          {repair.reference}
                        </span>
                        <span className="line-clamp-1 text-xs text-muted-foreground">
                          {formatDate(repair.received_at)} ·{" "}
                          {repair.reported_fault}
                        </span>
                      </span>
                      {repair.status ? (
                        <RepairStatusBadge status={repair.status} />
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
