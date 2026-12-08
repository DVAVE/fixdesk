import {
  CircleAlert,
  LinkIcon,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import { type ReactNode } from "react";

import { PhotoGallery } from "@/components/shared/photo-gallery";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PaymentPanel } from "@/features/customer-payments/components/payment-panel";
import { SeenMarker } from "@/features/customer-payments/components/seen-marker";
import { isPositiveAmount } from "@/features/customer-payments/constants";
import { type PaymentTarget } from "@/features/customer-payments/schemas";
import {
  DEVICE_TYPE_LABELS,
  deviceDisplayName,
} from "@/features/devices/constants";
import {
  PAYMENT_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/features/payments/constants";
import { formatDate, formatDateTime, formatPhone } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import {
  CUSTOMER_STATUS_DESCRIPTIONS,
  CUSTOMER_STATUS_LABELS,
  PROGRESS_STEPS,
  progressStep,
  whatsAppUrl,
} from "../constants";
import { type CustomerRepairView } from "../queries";
import { type TrackingBusiness } from "../schemas";

/**
 * What a customer sees about one repair: status and progress, shop updates,
 * photos, cost and payments, history and how to contact the shop.
 *
 * Shared by the public tracking page and the "My repairs" pages of customer
 * accounts. Renders only fields of private.repair_customer_view(), which
 * never contains internal notes, diagnosis, staff or other customers.
 */
export function RepairStatusView({
  view,
  actions,
  target,
}: {
  view: CustomerRepairView;
  /** Shown under the heading, e.g. "Save to my account". */
  actions?: ReactNode;
  /**
   * How this customer reaches the repair (link or account). Enables paying,
   * "I've paid" and seen receipts; omitted for read-only previews.
   */
  target?: PaymentTarget;
}) {
  const { repair, business, balance } = view;
  const step = progressStep(repair.status);
  const closed = repair.status === "collected" || repair.status === "cancelled";
  const canPay =
    target !== undefined &&
    !closed &&
    repair.estimate_amount !== null &&
    isPositiveAmount(balance.balance_due);
  const latestUpdateAt = view.updates[0]?.at ?? null;
  const estimate = formatMoney(repair.estimate_amount, repair.currency);
  const device = deviceDisplayName({
    brand: repair.device_brand,
    model: repair.device_model,
  });

  return (
    <>
      <header className="grid gap-1">
        <p className="text-sm font-medium text-muted-foreground">
          {business.name}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Repair <span className="font-mono">{repair.reference}</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          {device} · {DEVICE_TYPE_LABELS[repair.device_type]}
        </p>
        {actions ? <div className="pt-2">{actions}</div> : null}
      </header>

      <Card>
        <CardHeader>
          <CardDescription>Current status</CardDescription>
          <CardTitle className="text-xl">
            {CUSTOMER_STATUS_LABELS[repair.status]}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5">
          <p className="text-sm">
            {CUSTOMER_STATUS_DESCRIPTIONS[repair.status]}
          </p>
          {step !== null ? (
            <ol className="grid grid-cols-5 gap-1" aria-label="Repair progress">
              {PROGRESS_STEPS.map((label, index) => (
                <li
                  key={label}
                  className="grid gap-1.5"
                  aria-current={index === step ? "step" : undefined}
                >
                  <span
                    className={cn(
                      "h-1.5 rounded-full",
                      index <= step ? "bg-primary" : "bg-muted",
                    )}
                    aria-hidden="true"
                  />
                  <span
                    className={cn(
                      "text-[0.6875rem] leading-tight sm:text-xs",
                      index === step
                        ? "font-semibold text-foreground"
                        : index < step
                          ? "text-foreground"
                          : "text-muted-foreground",
                    )}
                  >
                    {label}
                    <span className="sr-only">
                      {index < step
                        ? " (done)"
                        : index === step
                          ? " (current)"
                          : " (to do)"}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Detail label="Received">
              {formatDateTime(repair.received_at)}
            </Detail>
            {repair.promised_at && !repair.collected_at ? (
              <Detail label="Expected by">
                {formatDate(repair.promised_at)}
              </Detail>
            ) : null}
            {repair.completed_at ? (
              <Detail label="Ready since">
                {formatDateTime(repair.completed_at)}
              </Detail>
            ) : null}
            {repair.collected_at ? (
              <Detail label="Collected">
                {formatDateTime(repair.collected_at)}
              </Detail>
            ) : null}
            <Detail label="Reported problem" wide>
              <span className="whitespace-pre-line">
                {repair.reported_fault}
              </span>
            </Detail>
          </dl>
        </CardContent>
      </Card>

      {canPay && target ? (
        <PaymentPanel
          target={target}
          reference={repair.reference}
          businessName={business.name}
          currency={repair.currency}
          balanceDue={balance.balance_due!}
          depositOutstanding={view.deposit.outstanding}
          pesepay={view.payment_options.pesepay}
          methods={view.payment_options.methods}
          notices={view.payment_notices}
        />
      ) : null}

      {target && latestUpdateAt ? (
        <SeenMarker target={target} latestUpdateAt={latestUpdateAt} />
      ) : null}

      {view.updates.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Updates from the shop</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3">
              {view.updates.map((update, index) => (
                <li key={index} className="rounded-lg border bg-background p-3">
                  <time
                    dateTime={update.at}
                    className="mb-1 block text-xs text-muted-foreground"
                  >
                    {formatDateTime(update.at)}
                  </time>
                  <p className="text-sm whitespace-pre-line">{update.body}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {view.photos.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Photos</CardTitle>
          </CardHeader>
          <CardContent>
            <PhotoGallery
              photos={view.photos}
              fallbackAlt="Photo of your device"
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Cost and payments</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          <dl className="grid grid-cols-3 gap-3 rounded-lg border bg-background p-3">
            <Detail label="Estimate">{estimate ?? "Not yet"}</Detail>
            <Detail label="Paid">
              {formatMoney(balance.net_paid, repair.currency)}
            </Detail>
            <Detail label="Balance">
              {balance.balance_due === null
                ? "—"
                : formatMoney(balance.balance_due, repair.currency)}
            </Detail>
          </dl>
          {estimate === null ? (
            <p className="text-muted-foreground">
              The shop will give you a price once your device has been checked.
            </p>
          ) : null}
          {view.deposit.required ? (
            <p className="text-muted-foreground">
              Deposit: {formatMoney(view.deposit.required, repair.currency)}
              {view.deposit.outstanding
                ? `, ${formatMoney(view.deposit.outstanding, repair.currency)} still needed before the repair starts.`
                : ", paid."}
            </p>
          ) : null}
          {view.payments.length > 0 ? (
            <ul className="grid gap-2">
              {view.payments.map((payment, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    {PAYMENT_KIND_LABELS[payment.kind]} ·{" "}
                    {PAYMENT_METHOD_LABELS[payment.method]}
                    <span className="block text-xs text-muted-foreground">
                      {formatDateTime(payment.recorded_at)}
                    </span>
                  </span>
                  <span className="font-medium tabular-nums">
                    {payment.kind === "refund" ? "− " : ""}
                    {formatMoney(payment.amount, repair.currency)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="relative grid gap-4 border-l pl-5">
            {view.history
              .slice()
              .reverse()
              .map((entry, index) => (
                <li key={index} className="relative">
                  <span
                    className="absolute top-1.5 -left-[1.6875rem] size-2.5 rounded-full border-2 border-card bg-primary"
                    aria-hidden="true"
                  />
                  <span className="block text-sm font-medium">
                    {CUSTOMER_STATUS_LABELS[entry.status]}
                  </span>
                  <time
                    dateTime={entry.at}
                    className="text-xs text-muted-foreground"
                  >
                    {formatDateTime(entry.at)}
                  </time>
                </li>
              ))}
          </ol>
        </CardContent>
      </Card>

      <ShopContactCard business={business} reference={repair.reference} />
    </>
  );
}

function Detail({
  label,
  wide = false,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid content-start gap-0.5", wide && "sm:col-span-2")}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

export function ShopContactCard({
  business,
  reference,
}: {
  business: TrackingBusiness;
  reference?: string;
}) {
  const message = reference
    ? `Hello ${business.name}, I'm asking about my repair ${reference}.`
    : `Hello ${business.name}, I'm asking about my repair.`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Contact {business.name}</CardTitle>
        <CardDescription className="flex items-start gap-1.5">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {business.address ? `${business.address}, ` : ""}
            {business.city}
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2">
        <Button asChild variant="outline">
          <a href={`tel:${business.phone}`}>
            <Phone aria-hidden="true" />
            Call {formatPhone(business.phone)}
          </a>
        </Button>
        <Button asChild>
          <a
            href={whatsAppUrl(business.phone, message)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle aria-hidden="true" />
            WhatsApp
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}

export function TrackingNotice({
  title,
  body,
  icon = "alert",
  children,
}: {
  title: string;
  body: string;
  icon?: "alert" | "link";
  children?: ReactNode;
}) {
  const Icon = icon === "link" ? LinkIcon : CircleAlert;
  return (
    <Card>
      <CardHeader className="items-center text-center">
        <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted">
          <Icon className="size-6 text-muted-foreground" aria-hidden="true" />
        </div>
        <CardTitle className="text-xl">
          <h1>{title}</h1>
        </CardTitle>
        <CardDescription>{body}</CardDescription>
      </CardHeader>
      {children ? (
        <CardContent className="flex flex-wrap justify-center gap-2">
          {children}
        </CardContent>
      ) : null}
    </Card>
  );
}
