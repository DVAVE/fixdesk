import { Mail, MapPin, Phone, Timer, Trophy, Truck } from "lucide-react";
import Link from "next/link";

import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { formatDateTime, formatPhone } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { acceptSupplierQuote } from "../actions";
import {
  QUOTE_SORT_LABELS,
  type QuoteSort,
  quoteHighlights,
  sortQuotes,
} from "../compare";
import {
  formatAvailability,
  formatWarranty,
  PART_CONDITION_LABELS,
  type PartsRequestStatus,
} from "../constants";
import type { PartsRequestQuote, PartsRequestRecipient } from "../queries";
import { QuoteStatusBadge } from "./status-badges";

type Supplier = NonNullable<PartsRequestRecipient["supplier"]>;

type QuoteComparisonProps = {
  partsRequestId: string;
  requestStatus: PartsRequestStatus;
  requestedQuantity: number;
  quotes: PartsRequestQuote[];
  recipients: PartsRequestRecipient[];
  sort: QuoteSort;
};

/**
 * Quotations side by side. Live quotations first (sorted as chosen), with
 * the lowest unit price per currency and the fastest highlighted; withdrawn
 * quotations are listed underneath for reference.
 */
export function QuoteComparison({
  partsRequestId,
  requestStatus,
  requestedQuantity,
  quotes,
  recipients,
  sort,
}: QuoteComparisonProps) {
  const suppliers = new Map<string, Supplier>(
    recipients.flatMap((r) =>
      r.supplier ? [[r.supplier_id, r.supplier]] : [],
    ),
  );
  const live = sortQuotes(
    quotes.filter((q) => q.status !== "withdrawn"),
    sort,
  );
  const withdrawn = quotes.filter((q) => q.status === "withdrawn");
  const { lowestPrice, fastest } = quoteHighlights(live);

  if (live.length === 0 && withdrawn.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {requestStatus === "open"
          ? "No quotations yet. Suppliers see the request on their open requests list; quotations appear here as soon as they are sent."
          : "No quotations were received for this request."}
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      {live.length > 1 ? (
        <nav
          aria-label="Sort quotations"
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <span className="text-muted-foreground">Sort by</span>
          {(Object.keys(QUOTE_SORT_LABELS) as QuoteSort[]).map((value) => (
            <Link
              key={value}
              href={`/parts-requests/${partsRequestId}${value === "price" ? "" : `?sort=${value}`}`}
              scroll={false}
              aria-current={sort === value ? "true" : undefined}
              className={cn(
                "rounded-full border px-3 py-1",
                sort === value
                  ? "border-primary bg-accent font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {QUOTE_SORT_LABELS[value]}
            </Link>
          ))}
        </nav>
      ) : null}

      {live.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {live.map((quote) => (
            <QuoteCard
              key={quote.id}
              quote={quote}
              supplier={suppliers.get(quote.supplier_id)}
              requestStatus={requestStatus}
              requestedQuantity={requestedQuantity}
              isLowest={lowestPrice.has(quote.id)}
              isFastest={fastest.has(quote.id)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          No live quotations. Withdrawn quotations are listed below.
        </p>
      )}

      {withdrawn.length > 0 ? (
        <div className="grid gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">
            Withdrawn by the supplier
          </h3>
          <ul className="grid gap-1 text-sm text-muted-foreground">
            {withdrawn.map((quote) => (
              <li key={quote.id}>
                {suppliers.get(quote.supplier_id)?.name ?? "Supplier"} ·{" "}
                withdrawn {formatDateTime(quote.withdrawn_at)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function QuoteCard({
  quote,
  supplier,
  requestStatus,
  requestedQuantity,
  isLowest,
  isFastest,
}: {
  quote: PartsRequestQuote;
  supplier: Supplier | undefined;
  requestStatus: PartsRequestStatus;
  requestedQuantity: number;
  isLowest: boolean;
  isFastest: boolean;
}) {
  const supplierName = supplier?.name ?? "Supplier";
  const total = formatMoney(quote.total_price_text, quote.currency);
  const unit = formatMoney(quote.unit_price_text, quote.currency);
  const accepted = quote.status === "accepted";
  const canAccept = requestStatus === "open" && quote.status === "submitted";

  return (
    <li
      className={cn(
        "grid content-start gap-4 rounded-xl border bg-card p-4",
        accepted && "border-success ring-1 ring-success/40",
        quote.status === "not_selected" && "opacity-75",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid min-w-0 gap-1">
          <h3 className="font-semibold">{supplierName}</h3>
          {supplier ? (
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden="true" />
                {supplier.city}
              </span>
              {supplier.delivers_nationwide ? (
                <span className="inline-flex items-center gap-1">
                  <Truck className="size-3.5" aria-hidden="true" />
                  Delivers nationwide
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {isLowest ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-success/10 px-2.5 text-xs font-medium text-success">
              <Trophy className="size-3.5" aria-hidden="true" />
              Lowest price
            </span>
          ) : null}
          {isFastest ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-info/10 px-2.5 text-xs font-medium text-info">
              <Timer className="size-3.5" aria-hidden="true" />
              Fastest
            </span>
          ) : null}
          {quote.status !== "submitted" ? (
            <QuoteStatusBadge status={quote.status} />
          ) : null}
        </div>
      </div>

      <div>
        <p className="text-2xl font-semibold tabular-nums">{total}</p>
        <p className="text-sm text-muted-foreground">
          {quote.quantity} × {unit}
          {quote.quantity < requestedQuantity
            ? ` · only ${quote.quantity} of ${requestedQuantity} available`
            : ""}
        </p>
      </div>

      {/* content-start keeps each label next to its value when a
          neighbouring value wraps onto two lines. */}
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div className="grid content-start gap-0.5">
          <dt className="text-xs text-muted-foreground">Condition</dt>
          <dd>{PART_CONDITION_LABELS[quote.part_condition]}</dd>
        </div>
        <div className="grid content-start gap-0.5">
          <dt className="text-xs text-muted-foreground">Ready</dt>
          <dd>{formatAvailability(quote.available_in_days)}</dd>
        </div>
        <div className="grid content-start gap-0.5">
          <dt className="text-xs text-muted-foreground">Warranty</dt>
          <dd>{formatWarranty(quote.warranty_days)}</dd>
        </div>
      </dl>

      {quote.notes ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-line">
          {quote.notes}
        </p>
      ) : null}

      <p className="text-xs text-muted-foreground">
        {quote.revision > 1 ? "Updated" : "Sent"}{" "}
        {formatDateTime(quote.submitted_at)}
      </p>

      {accepted && supplier ? (
        <div className="grid gap-1.5 rounded-lg border border-success/40 bg-success/5 p-3 text-sm">
          <p className="font-medium">
            Contact the supplier to arrange the part
          </p>
          {supplier.contact_person ? <p>{supplier.contact_person}</p> : null}
          <a
            href={`tel:${supplier.phone}`}
            className="inline-flex items-center gap-1.5 hover:text-primary"
          >
            <Phone className="size-4" aria-hidden="true" />
            {formatPhone(supplier.phone)}
          </a>
          {supplier.email ? (
            <span className="inline-flex items-center gap-1.5 break-all">
              <Mail className="size-4 shrink-0" aria-hidden="true" />
              {supplier.email}
            </span>
          ) : null}
        </div>
      ) : null}

      {canAccept ? (
        <ConfirmActionButton
          action={acceptSupplierQuote.bind(null, {
            quoteId: quote.id,
            expectedRevision: quote.revision,
          })}
          triggerVariant="default"
          title={`Accept ${supplierName}'s quotation?`}
          description={
            <>
              You are accepting {total} ({quote.quantity} × {unit},{" "}
              {PART_CONDITION_LABELS[quote.part_condition].toLowerCase()}). The
              request closes and the other suppliers&apos; quotations are marked
              as not selected. This cannot be undone.
            </>
          }
          confirmLabel="Accept quotation"
          successMessage={`Quotation from ${supplierName} accepted.`}
        >
          Accept quotation
        </ConfirmActionButton>
      ) : null}
    </li>
  );
}
