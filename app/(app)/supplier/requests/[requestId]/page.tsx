import { Mail, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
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
import {
  PartsRequestStatusBadge,
  QuoteStatusBadge,
} from "@/features/parts/components/status-badges";
import {
  formatAvailability,
  formatWarranty,
  PART_CONDITION_LABELS,
  partsDeviceName,
} from "@/features/parts/constants";
import { withdrawSupplierQuote } from "@/features/suppliers/actions";
import { QuoteForm } from "@/features/suppliers/components/quote-form";
import {
  getSupplierRequest,
  type SupplierOwnQuote,
} from "@/features/suppliers/queries";
import { requireNavAccess } from "@/lib/auth/nav-access";
import { formatDate, formatDateTime, formatPhone } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Parts request" };

export default async function SupplierRequestPage({
  params,
}: PageProps<"/supplier/requests/[requestId]">) {
  const supplier = await requireNavAccess("/supplier/requests");
  const { requestId } = await params;
  // RLS returns nothing for a request not sent to this supplier.
  const request = await getSupplierRequest(supplier.id, requestId);
  if (!request) notFound();

  const open = request.status === "open";
  const quote = request.quote;
  const device = partsDeviceName(request);
  const editableQuote =
    quote && (quote.status === "submitted" || quote.status === "withdrawn")
      ? quote
      : null;

  return (
    <div className="space-y-6">
      <BackLink href="/supplier/requests" label="Open requests" />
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Your quotation</CardTitle>
                <QuoteStatusBadge status={quote?.status ?? null} />
              </div>
              <CardDescription>
                {quoteDescription(open, request.status, quote)}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              {/* Read-only summary once the quotation can no longer change. */}
              {quote && (!open || !editableQuote) ? (
                <QuoteSummary quote={quote} />
              ) : null}
              {open ? (
                <QuoteForm
                  partsRequestId={request.id}
                  requestedQuantity={request.quantity}
                  preferredCondition={request.preferred_condition}
                  existing={
                    editableQuote
                      ? {
                          ...editableQuote,
                          status: editableQuote.status as
                            "submitted" | "withdrawn",
                        }
                      : null
                  }
                />
              ) : null}
              {open && quote?.status === "submitted" ? (
                <div className="border-t pt-4">
                  <ConfirmActionButton
                    action={withdrawSupplierQuote.bind(null, quote.id)}
                    triggerVariant="outline"
                    triggerClassName="text-destructive hover:text-destructive"
                    title="Withdraw your quotation?"
                    description="The repair business will no longer be able to accept it. You can send a new quotation while the request is open."
                    confirmLabel="Withdraw quotation"
                    cancelLabel="Keep quotation"
                    destructive
                    successMessage="Quotation withdrawn."
                  >
                    Withdraw quotation
                  </ConfirmActionButton>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="order-first grid content-start gap-6 lg:order-none">
          <Card>
            <CardHeader>
              <CardTitle>Request</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm">
                <Detail label="Category">{request.category?.name}</Detail>
                <Detail label="Part">{request.part_name}</Detail>
                <Detail label="Quantity">{request.quantity}</Detail>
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
                {request.description ? (
                  <Detail label="Details">
                    <span className="whitespace-pre-line">
                      {request.description}
                    </span>
                  </Detail>
                ) : null}
                <Detail label="Received">
                  {formatDateTime(request.created_at)}
                </Detail>
              </dl>
            </CardContent>
          </Card>

          {request.business ? (
            <Card>
              <CardHeader>
                <CardTitle>Repair business</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm">
                <p className="font-medium">{request.business.name}</p>
                <p className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <MapPin className="size-4" aria-hidden="true" />
                  {[request.business.address, request.business.city]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <a
                  href={`tel:${request.business.phone}`}
                  className="inline-flex items-center gap-1.5 hover:text-primary"
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {formatPhone(request.business.phone)}
                </a>
                {request.business.email ? (
                  <span className="inline-flex items-center gap-1.5 break-all">
                    <Mail className="size-4 shrink-0" aria-hidden="true" />
                    {request.business.email}
                  </span>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function quoteDescription(
  open: boolean,
  status: string,
  quote: SupplierOwnQuote | null,
): string {
  if (quote?.status === "accepted") {
    return `The repair business accepted your quotation on ${formatDateTime(quote.accepted_at)}. They will contact you to arrange the part.`;
  }
  if (quote?.status === "not_selected") {
    return "The repair business accepted another supplier's quotation.";
  }
  if (!open) {
    return status === "cancelled"
      ? "The repair business cancelled this request."
      : "This request is closed.";
  }
  if (quote?.status === "submitted") {
    return "The repair business can see and accept your quotation. You can update it or withdraw it until they decide.";
  }
  if (quote?.status === "withdrawn") {
    return "You withdrew your quotation. You can send a new one while the request is open.";
  }
  return "Only this repair business sees your price. Other suppliers cannot see it.";
}

function QuoteSummary({ quote }: { quote: SupplierOwnQuote }) {
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
      <Detail label="Total">
        <span className="font-semibold tabular-nums">
          {formatMoney(quote.total_price_text, quote.currency)}
        </span>
      </Detail>
      <Detail label="Price per unit">
        {formatMoney(quote.unit_price_text, quote.currency)} × {quote.quantity}
      </Detail>
      <Detail label="Condition">
        {PART_CONDITION_LABELS[quote.part_condition]}
      </Detail>
      <Detail label="Ready · warranty">
        {formatAvailability(quote.available_in_days)} ·{" "}
        {formatWarranty(quote.warranty_days)}
      </Detail>
    </dl>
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
