import { Eye, ImageOff, Lock, Package } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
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
import { PartsRequestStatusBadge } from "@/features/parts/components/status-badges";
import { listPartsRequestsForRepair } from "@/features/parts/queries";
import { MAX_ATTACHMENTS_PER_REPAIR } from "@/features/repairs/attachments";
import { DeletePhotoButton } from "@/features/repairs/components/delete-photo-button";
import { RepairDetailsForm } from "@/features/repairs/components/repair-details-form";
import { RepairNoteForm } from "@/features/repairs/components/repair-note-form";
import { RepairPhotoUpload } from "@/features/repairs/components/repair-photo-upload";
import { RepairStatusBadge } from "@/features/repairs/components/repair-status-badge";
import { RepairStatusControl } from "@/features/repairs/components/repair-status-control";
import { getRepair } from "@/features/repairs/queries";
import {
  isRepairClosed,
  REPAIR_STATUS_LABELS,
} from "@/features/repairs/status";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { formatDate, formatDateTime, formatPhone } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { uuidSchema } from "@/lib/validation/fields";

const isUuid = (value: string) => uuidSchema.safeParse(value).success;

export const metadata: Metadata = { title: "Repair" };

function VisibilityBadge({
  visibility,
}: {
  visibility: "internal" | "customer";
}) {
  return visibility === "customer" ? (
    <Badge className="bg-info/10 text-info">
      <Eye aria-hidden="true" />
      Customer can see
    </Badge>
  ) : (
    <Badge variant="secondary">
      <Lock aria-hidden="true" />
      Internal
    </Badge>
  );
}

export default async function RepairPage({
  params,
}: PageProps<"/repairs/[repairId]">) {
  const business = await requireNavAccess("/repairs");
  const { repairId } = await params;
  const [repair, partsRequests] = await Promise.all([
    getRepair(business.id, repairId),
    // Skips the query for IDs that are not UUIDs (getRepair returns null).
    isUuid(repairId)
      ? listPartsRequestsForRepair(business.id, repairId)
      : Promise.resolve([]),
  ]);
  if (!repair) notFound();

  const closed = isRepairClosed(repair.status);
  const estimate = formatMoney(repair.estimate_amount_text, repair.currency);

  return (
    <div className="space-y-6">
      <BackLink href="/repairs" label="Repairs" />
      <PageHeader
        title={repair.reference}
        description={`${deviceDisplayName(repair.device)} · received ${formatDateTime(repair.received_at)}`}
        actions={
          <RepairStatusBadge
            status={repair.status}
            className="h-8 px-3 text-sm"
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main column */}
        <div className="grid min-w-0 gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Diagnosis and estimate</CardTitle>
              <CardDescription>
                {estimate
                  ? `Current estimate: ${estimate}`
                  : "No estimate yet."}
                {repair.promised_at
                  ? ` · Promised by ${formatDate(repair.promised_at)}`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RepairDetailsForm
                repairJobId={repair.id}
                closed={closed}
                defaultValues={{
                  reportedFault: repair.reported_fault,
                  intakeCondition: repair.intake_condition ?? "",
                  diagnosis: repair.diagnosis ?? "",
                  estimateAmount: repair.estimate_amount_text ?? "",
                  currency: repair.currency,
                  promisedAt: repair.promised_at ?? "",
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Parts</CardTitle>
                {!closed ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/parts-requests/new?repair=${repair.id}`}>
                      <Package aria-hidden="true" />
                      Request a part
                    </Link>
                  </Button>
                ) : null}
              </div>
              <CardDescription>
                Parts requests sent to suppliers for this repair.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {partsRequests.length > 0 ? (
                <ul className="grid gap-2">
                  {partsRequests.map((request) => (
                    <li
                      key={request.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-sm"
                    >
                      <div className="grid min-w-0 gap-0.5">
                        <Link
                          href={`/parts-requests/${request.id}`}
                          className="font-medium hover:text-primary hover:underline"
                        >
                          <span className="font-mono">{request.reference}</span>{" "}
                          · {request.part_name}
                        </Link>
                        <span className="text-xs text-muted-foreground">
                          {request.quote_count ?? 0}{" "}
                          {request.quote_count === 1
                            ? "quotation"
                            : "quotations"}{" "}
                          · sent {formatDate(request.created_at)}
                        </span>
                      </div>
                      {request.status ? (
                        <PartsRequestStatusBadge status={request.status} />
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No parts requested for this repair.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notes and customer updates</CardTitle>
              <CardDescription>
                Internal notes stay with your team. Customer updates will appear
                on the tracking page once it is available (Phase 5).
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <RepairNoteForm repairJobId={repair.id} />
              {repair.notes.length > 0 ? (
                <ul className="grid gap-3">
                  {repair.notes.map((note) => (
                    <li
                      key={note.id}
                      className="rounded-lg border bg-background p-3"
                    >
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <VisibilityBadge visibility={note.visibility} />
                        <span>{note.author?.full_name || "Team member"}</span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={note.created_at}>
                          {formatDateTime(note.created_at)}
                        </time>
                      </div>
                      <p className="text-sm whitespace-pre-line">{note.body}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No notes yet.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Photos</CardTitle>
              <CardDescription>
                Record the device&apos;s condition. Photos are stored privately
                and only your team can open them.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              {repair.attachments.length > 0 ? (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {repair.attachments.map((photo) => (
                    <li
                      key={photo.id}
                      className="overflow-hidden rounded-lg border bg-background"
                    >
                      {photo.url ? (
                        <a
                          href={photo.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block aspect-square bg-muted"
                        >
                          {/* Plain <img>: signed URLs expire after an hour, and
                              routing private photos through the image
                              optimiser would cache them on the server. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.url}
                            alt={
                              photo.caption ?? `Repair photo ${photo.file_name}`
                            }
                            loading="lazy"
                            className="size-full object-cover"
                          />
                        </a>
                      ) : (
                        <div className="flex aspect-square flex-col items-center justify-center gap-1 bg-muted text-xs text-muted-foreground">
                          <ImageOff className="size-5" aria-hidden="true" />
                          Unavailable
                        </div>
                      )}
                      <div className="flex items-start gap-1 p-2">
                        <div className="grid min-w-0 flex-1 gap-1">
                          <span className="truncate text-xs font-medium">
                            {photo.caption ?? photo.file_name}
                          </span>
                          <VisibilityBadge visibility={photo.visibility} />
                        </div>
                        <DeletePhotoButton
                          attachmentId={photo.id}
                          fileName={photo.file_name}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No photos yet.</p>
              )}
              <RepairPhotoUpload
                repairJobId={repair.id}
                remaining={
                  MAX_ATTACHMENTS_PER_REPAIR - repair.attachments.length
                }
              />
            </CardContent>
          </Card>
        </div>

        {/* Side column */}
        {/* On phones this column comes first: status is the most frequent
            action and should not sit below the photos. */}
        <div className="order-first grid content-start gap-6 lg:order-none">
          <Card>
            <CardHeader>
              <CardTitle>Status</CardTitle>
              <CardDescription>
                Currently: {REPAIR_STATUS_LABELS[repair.status]}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RepairStatusControl
                repairJobId={repair.id}
                currentStatus={repair.status}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Customer and device</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 text-sm">
                <div className="grid gap-0.5">
                  <dt className="text-muted-foreground">Customer</dt>
                  <dd>
                    <Link
                      href={`/customers/${repair.customer.id}`}
                      className="font-medium hover:text-primary hover:underline"
                    >
                      {repair.customer.full_name}
                    </Link>
                    <a
                      href={`tel:${repair.customer.phone}`}
                      className="block text-muted-foreground hover:text-primary"
                    >
                      {formatPhone(repair.customer.phone)}
                    </a>
                  </dd>
                </div>
                <div className="grid gap-0.5">
                  <dt className="text-muted-foreground">Device</dt>
                  <dd>
                    <Link
                      href={`/devices/${repair.device.id}`}
                      className="font-medium hover:text-primary hover:underline"
                    >
                      {deviceDisplayName(repair.device)}
                    </Link>
                    <span className="block text-muted-foreground">
                      {DEVICE_TYPE_LABELS[repair.device.device_type]}
                      {repair.device.colour ? ` · ${repair.device.colour}` : ""}
                    </span>
                    {repair.device.serial_number ? (
                      <span className="block font-mono text-xs text-muted-foreground">
                        {repair.device.serial_number}
                      </span>
                    ) : null}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status history</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative grid gap-4 border-l pl-5">
                {repair.history.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span
                      className="absolute top-1.5 -left-[1.6875rem] size-2.5 rounded-full border-2 border-card bg-primary"
                      aria-hidden="true"
                    />
                    <div className="grid gap-1">
                      <span className="text-sm font-medium">
                        {entry.from_status
                          ? `${REPAIR_STATUS_LABELS[entry.from_status]} → ${REPAIR_STATUS_LABELS[entry.to_status]}`
                          : `${REPAIR_STATUS_LABELS[entry.to_status]} (repair created)`}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(entry.created_at)} ·{" "}
                        {entry.changed_by_profile?.full_name || "Team member"}
                      </span>
                      {entry.note ? (
                        <p className="text-sm whitespace-pre-line text-muted-foreground">
                          {entry.note}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
