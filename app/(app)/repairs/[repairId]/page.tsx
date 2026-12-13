import {
  Check,
  CheckCheck,
  CircleAlert,
  Eye,
  Lock,
  Package,
  Plus,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/shared/page-header";
import { PhotoGallery } from "@/components/shared/photo-gallery";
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
import { RepairFollowersList } from "@/features/my-repairs/components/repair-followers-list";
import {
  listFollowerEmailStatus,
  listRepairFollowers,
} from "@/features/my-repairs/queries";
import { PartsRequestStatusBadge } from "@/features/parts/components/status-badges";
import { getPaymentSettings } from "@/features/payment-settings/queries";
import { listPartsRequestsForRepair } from "@/features/parts/queries";
import { DepositControl } from "@/features/payments/components/deposit-control";
import { PaymentNoticesList } from "@/features/payments/components/payment-notices-list";
import { RecordPaymentForm } from "@/features/payments/components/record-payment-form";
import { RepairPaymentsList } from "@/features/payments/components/repair-payments-list";
import {
  type PaymentKind,
  PAYMENT_METHOD_LABELS,
} from "@/features/payments/constants";
import {
  getRepairPayments,
  listPaymentNotices,
} from "@/features/payments/queries";
import { MAX_ATTACHMENTS_PER_REPAIR } from "@/features/repairs/attachments";
import { DeletePhotoButton } from "@/features/repairs/components/delete-photo-button";
import { PreviousRepairsList } from "@/features/repairs/components/previous-repairs-list";
import { RepairDetailsForm } from "@/features/repairs/components/repair-details-form";
import { RepairNoteForm } from "@/features/repairs/components/repair-note-form";
import { RepairPhotoUpload } from "@/features/repairs/components/repair-photo-upload";
import { RepairStatusBadge } from "@/features/repairs/components/repair-status-badge";
import { RepairStatusControl } from "@/features/repairs/components/repair-status-control";
import {
  type LiveAlert,
  LiveRepairUpdates,
  PAYMENT_NOTICES_ANCHOR,
} from "@/features/repairs/components/live-repair-updates";
import {
  getRepair,
  getRepairActivityStamp,
  listCustomerRepairs,
} from "@/features/repairs/queries";
import {
  isPreRepairStatus,
  isRepairClosed,
  REPAIR_STATUS_LABELS,
} from "@/features/repairs/status";
import { TrackingLinkPanel } from "@/features/tracking/components/tracking-link-panel";
import { trackingLinkAllowed } from "@/features/tracking/constants";
import { getLatestTrackingLink } from "@/features/tracking/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { formatDate, formatDateTime, formatPhone } from "@/lib/format";
import { amountRemaining, formatMoney } from "@/lib/money";
import { uuidSchema } from "@/lib/validation/fields";

const isUuid = (value: string) => uuidSchema.safeParse(value).success;

/** Any non-zero digit means the decimal text is above zero. */
const isPositive = (amount: string | null) =>
  amount !== null && /[1-9]/.test(amount);

export const metadata: Metadata = { title: "Repair" };

function VisibilityBadge({
  visibility,
}: {
  visibility: "internal" | "customer";
}) {
  return visibility === "customer" ? (
    <Badge className="max-w-full bg-info/10 text-info">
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

/** Whether the customer has opened their repair page since this update. */
function SeenReceipt({ seenAt }: { seenAt: string | null }) {
  return seenAt ? (
    <p className="mt-2 flex items-center gap-1 text-xs text-success">
      <CheckCheck className="size-3.5" aria-hidden="true" />
      Seen by customer {formatDateTime(seenAt)}
    </p>
  ) : (
    <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
      <Check className="size-3.5" aria-hidden="true" />
      Not seen yet
    </p>
  );
}

export default async function RepairPage({
  params,
}: PageProps<"/repairs/[repairId]">) {
  const business = await requireNavAccess("/repairs");
  const { repairId } = await params;
  // getRepair returns null for IDs that are not UUIDs; the other queries
  // are skipped for them.
  const validId = isUuid(repairId);
  // Taken BEFORE the page data, so a change made while the data is being
  // read always differs from it and the live check picks it up.
  const activityStamp = validId
    ? await getRepairActivityStamp(repairId).catch(() => null)
    : null;
  const [
    repair,
    partsRequests,
    money,
    trackingLink,
    followers,
    emailStatus,
    notices,
  ] = await Promise.all([
    getRepair(business.id, repairId),
    validId
      ? listPartsRequestsForRepair(business.id, repairId)
      : Promise.resolve([]),
    validId ? getRepairPayments(business.id, repairId) : Promise.resolve(null),
    validId
      ? getLatestTrackingLink(business.id, repairId)
      : Promise.resolve(null),
    validId ? listRepairFollowers(repairId) : Promise.resolve([]),
    validId
      ? listFollowerEmailStatus(business.id, repairId)
      : Promise.resolve(new Map()),
    validId
      ? listPaymentNotices(business.id, { repairJobId: repairId })
      : Promise.resolve([]),
  ]);
  if (!repair || !money) notFound();
  const [previousRepairs, paymentSettings] = await Promise.all([
    listCustomerRepairs(business.id, repair.customer.id, {
      excludeId: repair.id,
    }),
    getPaymentSettings(business.id),
  ]);
  // Customers see nothing to pay with until the shop adds payment options.
  const noPaymentOptions =
    paymentSettings.methods.length === 0 && !paymentSettings.pesepay.enabled;

  const closed = isRepairClosed(repair.status);
  const estimate = formatMoney(repair.estimate_amount_text, repair.currency);
  const preRepair = isPreRepairStatus(repair.status);
  const depositOutstanding =
    preRepair && repair.deposit_required_text
      ? amountRemaining(repair.deposit_required_text, money.netPaid)
      : null;
  const pendingNotices = notices.filter(
    (notice) => notice.status === "pending",
  );
  // Pop-ups when these first appear while the page is open.
  const liveAlerts: LiveAlert[] = [
    ...pendingNotices.map((notice) => ({
      id: `notice-${notice.id}`,
      message: `Customer says they paid ${formatMoney(notice.amount_text, notice.currency)} by ${PAYMENT_METHOD_LABELS[notice.method]}. Check it and confirm.`,
    })),
    ...money.payments
      .filter(
        (payment) =>
          payment.method === "pesepay" &&
          payment.kind !== "refund" &&
          !payment.voided_at,
      )
      .map((payment) => ({
        id: `payment-${payment.id}`,
        message: `Pesepay payment received: ${formatMoney(payment.amount_text, payment.currency)}.`,
      })),
  ];

  // Payments: deposits and payments while there is something left to pay
  // (and the repair is not cancelled); refunds once something was paid.
  const hasPaid = isPositive(money.netPaid);
  const canTakePayment =
    repair.status !== "cancelled" &&
    (money.balanceDue === null || isPositive(money.balanceDue));
  const paymentKinds: PaymentKind[] = [
    ...(canTakePayment ? (["deposit", "payment"] as const) : []),
    ...(hasPaid ? (["refund"] as const) : []),
  ];

  // New tracking links are refused 14 days after the repair closed.
  const closedAt = closed
    ? (repair.collected_at ??
      repair.history.find((entry) => entry.to_status === repair.status)
        ?.created_at ??
      repair.updated_at)
    : null;
  const canCreateTrackingLink = trackingLinkAllowed(closedAt);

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
      <LiveRepairUpdates
        repairJobId={repair.id}
        stamp={activityStamp}
        alerts={liveAlerts}
        className="-mt-3"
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
              <CardTitle>Payments</CardTitle>
              <CardDescription>
                Deposits, payments and refunds in {repair.currency}. The balance
                is calculated from these records.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <dl className="grid grid-cols-3 gap-3 rounded-lg border bg-background p-3 text-sm">
                <div className="grid content-start gap-0.5">
                  <dt className="text-muted-foreground">Estimate</dt>
                  <dd className="font-medium tabular-nums">
                    {estimate ?? "Not set"}
                  </dd>
                </div>
                <div className="grid content-start gap-0.5">
                  <dt className="text-muted-foreground">Paid</dt>
                  <dd className="font-medium tabular-nums">
                    {formatMoney(money.netPaid, repair.currency)}
                  </dd>
                </div>
                <div className="grid content-start gap-0.5">
                  <dt className="text-muted-foreground">Balance due</dt>
                  <dd className="font-semibold tabular-nums">
                    {money.balanceDue === null
                      ? "Set an estimate"
                      : formatMoney(money.balanceDue, repair.currency)}
                  </dd>
                </div>
              </dl>
              {noPaymentOptions && !closed ? (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
                  <p className="flex items-start gap-2">
                    <CircleAlert
                      className="mt-0.5 size-4 shrink-0 text-warning"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="font-medium">
                        Customers can&apos;t pay online yet.
                      </span>{" "}
                      Add your EcoCash, OneMoney, InnBucks, O&apos;mari, bank or
                      Pesepay details so they appear on the customer&apos;s
                      repair page with &quot;I&apos;ve paid&quot;.
                    </span>
                  </p>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/payment-settings">Payment settings</Link>
                  </Button>
                </div>
              ) : null}
              {repair.status !== "cancelled" ? (
                <DepositControl
                  key={repair.deposit_required_text ?? "none"}
                  repairJobId={repair.id}
                  currency={repair.currency}
                  depositRequired={repair.deposit_required_text}
                  depositOutstanding={depositOutstanding}
                  editable={preRepair}
                  isOwner={business.role === "owner"}
                  hasEstimate={repair.estimate_amount_text !== null}
                />
              ) : null}
              {notices.length > 0 ? (
                <div
                  id={PAYMENT_NOTICES_ANCHOR}
                  className="grid scroll-mt-20 gap-3"
                >
                  <h3 className="text-sm font-medium">
                    Customer says they paid
                    {pendingNotices.length > 0
                      ? ` (${pendingNotices.length} to check)`
                      : ""}
                  </h3>
                  <PaymentNoticesList notices={notices} />
                </div>
              ) : null}
              <RepairPaymentsList
                payments={money.payments}
                canVoid={business.role === "owner"}
              />
              {paymentKinds.length > 0 ? (
                <div className="grid gap-3 border-t pt-4">
                  <h3 className="text-sm font-medium">Record a payment</h3>
                  {/* Remount when the allowed types change (e.g. fully
                      paid → refunds only) so the form never holds a type
                      it no longer offers. */}
                  <RecordPaymentForm
                    key={paymentKinds.join(",")}
                    repairJobId={repair.id}
                    currency={repair.currency}
                    kinds={paymentKinds}
                    balanceDue={money.balanceDue}
                  />
                </div>
              ) : (
                <p className="border-t pt-4 text-sm text-muted-foreground">
                  {repair.status === "cancelled"
                    ? "This repair was cancelled and nothing is left to refund."
                    : "Nothing is due on this repair."}
                </p>
              )}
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
                Internal notes stay with your team. Customer updates appear on
                the customer&apos;s tracking page.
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
                      {note.visibility === "customer" ? (
                        <SeenReceipt seenAt={note.seen_by_customer_at} />
                      ) : null}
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
                Record the device&apos;s condition. Photos are stored privately.
                Only photos marked &ldquo;customer can see&rdquo; appear on the
                tracking page.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              {repair.attachments.length > 0 ? (
                <PhotoGallery
                  fallbackAlt="Repair photo"
                  photos={repair.attachments.map((photo) => ({
                    id: photo.id,
                    url: photo.url,
                    caption: photo.caption,
                    alt: photo.caption ?? `Repair photo ${photo.file_name}`,
                    footer: (
                      // Caption + delete on one line, the badge on its own
                      // line so it never runs under the button on phones.
                      <div className="grid grid-cols-[minmax(0,1fr)] gap-1 p-2">
                        <div className="flex items-center gap-1">
                          <span className="min-w-0 flex-1 truncate text-xs font-medium">
                            {photo.caption ?? photo.file_name}
                          </span>
                          <DeletePhotoButton
                            attachmentId={photo.id}
                            fileName={photo.file_name}
                          />
                        </div>
                        <VisibilityBadge visibility={photo.visibility} />
                      </div>
                    ),
                  }))}
                />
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
            <CardContent className="grid gap-3">
              {depositOutstanding ? (
                <p className="flex items-start gap-1.5 rounded-lg border border-warning/40 bg-warning/10 p-2.5 text-xs">
                  <Lock
                    className="mt-0.5 size-3.5 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <span>
                    Deposit of{" "}
                    {formatMoney(depositOutstanding, repair.currency)} not paid
                    yet. Work can&apos;t start (awaiting parts / in repair)
                    until it is paid
                    {business.role === "owner" ? " or you waive it" : ""}.
                  </span>
                </p>
              ) : null}
              <RepairStatusControl
                repairJobId={repair.id}
                currentStatus={repair.status}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Customer tracking link</CardTitle>
            </CardHeader>
            <CardContent>
              <TrackingLinkPanel
                repairJobId={repair.id}
                reference={repair.reference}
                businessName={business.name}
                customerName={repair.customer.full_name}
                customerPhone={repair.customer.phone}
                latest={trackingLink}
                canCreate={canCreateTrackingLink}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Customer accounts following</CardTitle>
              <CardDescription>
                FixDesk customer accounts that see this repair in My repairs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RepairFollowersList
                repairJobId={repair.id}
                followers={followers}
                emailStatus={emailStatus}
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Previous repairs</CardTitle>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/repairs/new?customer=${repair.customer.id}`}>
                    <Plus aria-hidden="true" />
                    New repair
                  </Link>
                </Button>
              </div>
              <CardDescription>
                Other repairs for {repair.customer.full_name}. Each one is a
                separate ticket.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PreviousRepairsList repairs={previousRepairs} />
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
