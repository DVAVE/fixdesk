import { Pencil, Plus, Smartphone, Wrench } from "lucide-react";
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
import { getCustomer } from "@/features/customers/queries";
import {
  DEVICE_TYPE_LABELS,
  deviceDisplayName,
} from "@/features/devices/constants";
import { RepairStatusBadge } from "@/features/repairs/components/repair-status-badge";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { formatDate, formatPhone } from "@/lib/format";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({
  params,
}: PageProps<"/customers/[customerId]">) {
  const business = await requireNavAccess("/customers");
  const { customerId } = await params;
  const customer = await getCustomer(business.id, customerId);
  if (!customer) notFound();

  return (
    <div className="space-y-6">
      <BackLink href="/customers" label="Customers" />
      <PageHeader
        title={customer.full_name}
        description={`Customer since ${formatDate(customer.created_at)}`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/customers/${customer.id}/edit`}>
                <Pencil aria-hidden="true" />
                Edit
              </Link>
            </Button>
            <Button asChild>
              <Link href={`/repairs/new?customer=${customer.id}`}>
                <Plus aria-hidden="true" />
                New repair
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Contact details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm">
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="font-medium">
                  <a
                    href={`tel:${customer.phone}`}
                    className="hover:text-primary hover:underline"
                  >
                    {formatPhone(customer.phone)}
                  </a>
                </dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-medium break-all">
                  {customer.email ?? "—"}
                </dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-muted-foreground">Notes</dt>
                <dd className="whitespace-pre-line">{customer.notes ?? "—"}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div className="grid gap-1">
              <CardTitle>Devices</CardTitle>
              <CardDescription>
                {customer.devices.length === 0
                  ? "No devices recorded yet."
                  : `${customer.devices.length} recorded`}
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/customers/${customer.id}/devices/new`}>
                <Plus aria-hidden="true" />
                Add device
              </Link>
            </Button>
          </CardHeader>
          {customer.devices.length > 0 ? (
            <CardContent>
              <ul className="divide-y">
                {customer.devices.map((device) => (
                  <li key={device.id}>
                    <Link
                      href={`/devices/${device.id}`}
                      className="-mx-2 flex items-center gap-3 rounded-md px-2 py-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <Smartphone
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="grid flex-1 gap-0.5">
                        <span className="text-sm font-medium">
                          {deviceDisplayName(device)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {DEVICE_TYPE_LABELS[device.device_type]}
                          {device.colour ? ` · ${device.colour}` : ""}
                          {device.serial_number
                            ? ` · ${device.serial_number}`
                            : ""}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          ) : null}
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Repair history</CardTitle>
          <CardDescription>
            {customer.repairs.length === 0
              ? "No repairs yet."
              : "Most recent first."}
          </CardDescription>
        </CardHeader>
        {customer.repairs.length > 0 ? (
          <CardContent>
            <ul className="divide-y">
              {customer.repairs.map((repair) => (
                <li key={repair.id}>
                  <Link
                    href={`/repairs/${repair.id}`}
                    className="-mx-2 flex flex-col gap-2 rounded-md px-2 py-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex-row sm:items-center"
                  >
                    <Wrench
                      className="hidden size-4 shrink-0 text-muted-foreground sm:block"
                      aria-hidden="true"
                    />
                    <span className="grid flex-1 gap-0.5">
                      <span className="text-sm font-medium">
                        <span className="font-mono">{repair.reference}</span>
                        {" · "}
                        {deviceDisplayName({
                          brand: repair.device_brand,
                          model: repair.device_model,
                        })}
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
  );
}
