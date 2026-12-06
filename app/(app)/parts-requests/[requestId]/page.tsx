import { Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/shared/back-link";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { PageHeader } from "@/components/shared/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cancelPartsRequest } from "@/features/parts/actions";
import { isQuoteSort } from "@/features/parts/compare";
import { AddRecipientsForm } from "@/features/parts/components/add-recipients-form";
import { QuoteComparison } from "@/features/parts/components/quote-comparison";
import {
  PartsRequestStatusBadge,
  QuoteStatusBadge,
} from "@/features/parts/components/status-badges";
import {
  PART_CONDITION_LABELS,
  partsDeviceName,
} from "@/features/parts/constants";
import {
  getPartsRequest,
  listEligibleSuppliersForBusiness,
} from "@/features/parts/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { formatDate, formatDateTime, formatPhone } from "@/lib/format";
import { firstParam } from "@/lib/search";

export const metadata: Metadata = { title: "Parts request" };

export default async function PartsRequestPage({
  params,
  searchParams,
}: PageProps<"/parts-requests/[requestId]">) {
  const business = await requireNavAccess("/parts-requests");
  const { requestId } = await params;
  const sortParam = firstParam((await searchParams).sort);
  const sort = isQuoteSort(sortParam) ? sortParam : "price";

  const request = await getPartsRequest(business.id, requestId);
  if (!request) notFound();

  const open = request.status === "open";
  const recipientIds = new Set(request.recipients.map((r) => r.supplier_id));
  const moreSuppliers = open
    ? (
        await listEligibleSuppliersForBusiness(business.id, request.category_id)
      ).filter((s) => !recipientIds.has(s.supplierId))
    : [];
  const quoteBySupplier = new Map(
    request.quotes.map((q) => [q.supplier_id, q.status]),
  );
  const device = partsDeviceName(request);
  const liveQuotes = request.quotes.filter(
    (q) => q.status !== "withdrawn",
  ).length;

  return (
    <div className="space-y-6">
      <BackLink href="/parts-requests" label="Parts requests" />
      <PageHeader
        title={request.reference}
        description={`${request.part_name}${request.quantity > 1 ? ` × ${request.quantity}` : ""}${device ? ` · ${device}` : ""}`}
        actions={
          <PartsRequestStatusBadge
            status={request.status}
            className="h-8 px-3 text-sm"
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Quotations</CardTitle>
              <CardDescription>
                {request.status === "accepted"
                  ? `Accepted ${formatDateTime(request.accepted_at)}.`
                  : request.status === "cancelled"
                    ? `This request was cancelled ${formatDateTime(request.cancelled_at)}.`
                    : `${liveQuotes} of ${request.recipients.length} suppliers have quoted. Accepting one closes the request.`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <QuoteComparison
                partsRequestId={request.id}
                requestStatus={request.status}
                requestedQuantity={request.quantity}
                quotes={request.quotes}
                recipients={request.recipients}
                sort={sort}
              />
            </CardContent>
          </Card>

          {open && moreSuppliers.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Send to more suppliers</CardTitle>
                <CardDescription>
                  These suppliers also stock{" "}
                  {request.category?.name ?? "this category"} but have not
                  received this request.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AddRecipientsForm
                  partsRequestId={request.id}
                  suppliers={moreSuppliers}
                />
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Request</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <dl className="grid gap-3 text-sm">
                <Detail label="Category">{request.category?.name}</Detail>
                <Detail label="Part">
                  {request.part_name} (quantity {request.quantity})
                </Detail>
                <Detail label="Condition">
                  {request.preferred_condition
                    ? PART_CONDITION_LABELS[request.preferred_condition]
                    : "Any condition"}
                </Detail>
                <Detail label="Device">{device ?? "Not specified"}</Detail>
                <Detail label="Needed by">
                  {request.needed_by
                    ? formatDate(request.needed_by)
                    : "No date"}
                </Detail>
                {request.repair ? (
                  <Detail label="Repair">
                    <Link
                      href={`/repairs/${request.repair.id}`}
                      className="font-mono hover:text-primary hover:underline"
                    >
                      {request.repair.reference}
                    </Link>
                  </Detail>
                ) : null}
                {request.description ? (
                  <Detail label="Details for suppliers">
                    <span className="whitespace-pre-line">
                      {request.description}
                    </span>
                  </Detail>
                ) : null}
                <Detail label="Sent">
                  {formatDateTime(request.created_at)}
                  {request.created_by_profile?.full_name
                    ? ` by ${request.created_by_profile.full_name}`
                    : ""}
                </Detail>
              </dl>
              {open ? (
                <ConfirmActionButton
                  action={cancelPartsRequest.bind(null, request.id)}
                  triggerVariant="outline"
                  triggerClassName="text-destructive hover:text-destructive"
                  title={`Cancel ${request.reference}?`}
                  description="Suppliers will see that the request is cancelled and can no longer quote. This cannot be undone; you can send a new request later."
                  confirmLabel="Cancel request"
                  cancelLabel="Keep request"
                  destructive
                  successMessage={`${request.reference} cancelled.`}
                >
                  Cancel request
                </ConfirmActionButton>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Suppliers</CardTitle>
              <CardDescription>
                Sent to {request.recipients.length}{" "}
                {request.recipients.length === 1 ? "supplier" : "suppliers"}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-3">
                {request.recipients.map((recipient) => (
                  <li
                    key={recipient.supplier_id}
                    className="flex items-start justify-between gap-2 text-sm"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="font-medium">
                        {recipient.supplier?.name ?? "Supplier"}
                      </span>
                      {recipient.supplier ? (
                        <a
                          href={`tel:${recipient.supplier.phone}`}
                          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
                        >
                          <Phone className="size-3" aria-hidden="true" />
                          {formatPhone(recipient.supplier.phone)} ·{" "}
                          {recipient.supplier.city}
                        </a>
                      ) : null}
                    </div>
                    <QuoteStatusBadge
                      status={
                        quoteBySupplier.get(recipient.supplier_id) ?? null
                      }
                    />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid content-start gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
