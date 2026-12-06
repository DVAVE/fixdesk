import {
  CircleAlert,
  Clock,
  LinkIcon,
  MapPin,
  MessageCircle,
  Phone,
  Wrench,
} from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import {
  DEVICE_TYPE_LABELS,
  deviceDisplayName,
} from "@/features/devices/constants";
import {
  PAYMENT_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/features/payments/constants";
import {
  CUSTOMER_STATUS_DESCRIPTIONS,
  CUSTOMER_STATUS_LABELS,
  PROGRESS_STEPS,
  progressStep,
  whatsAppUrl,
} from "@/features/tracking/constants";
import {
  getTrackingView,
  type TrackingView,
} from "@/features/tracking/queries";
import { type TrackingBusiness } from "@/features/tracking/schemas";
import { formatDate, formatDateTime, formatPhone } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Public repair tracking page for customers ("/track/<token>").
 *
 * No sign-in: the unguessable token in the URL is the credential. The page
 * runs as the anonymous database role and shows only what
 * public.get_repair_tracking() returns (customer-safe fields). proxy.ts
 * rate-limits these URLs and next.config.ts sets no-referrer / noindex /
 * no-store headers so the token does not leak.
 */

export const metadata: Metadata = {
  title: "Repair status",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function TrackPage({ params }: PageProps<"/track/[token]">) {
  return (
    <div className="min-h-svh bg-muted/40 px-4 py-6 sm:py-10">
      <div className="mx-auto grid w-full max-w-xl gap-4">
        <Suspense fallback={<TrackingSkeleton />}>
          <Tracking params={params} />
        </Suspense>
        <footer className="pt-2 text-center text-xs text-muted-foreground">
          Repair tracking by {siteConfig.name}. This page is private to you:
          please don&apos;t share the link.
        </footer>
      </div>
    </div>
  );
}

async function Tracking({
  params,
}: Pick<PageProps<"/track/[token]">, "params">) {
  const { token } = await params;
  const view = await getTrackingView(token);

  switch (view.state) {
    case "not_found":
      return (
        <Notice
          title="This link is not valid"
          body="Check that you opened the full link from the repair shop's message. If it still does not work, ask the shop to send a new link."
        />
      );
    case "revoked":
      return (
        <>
          <Notice
            title="This link has been turned off"
            body="The repair shop has replaced or turned off this link. Contact them for a new one."
          />
          <ContactCard business={view.business} />
        </>
      );
    case "expired":
      return (
        <>
          <Notice
            title="This link has expired"
            body="Tracking links stop working a while after a repair is finished. Contact the repair shop if you need help."
          />
          <ContactCard business={view.business} />
        </>
      );
    case "ok":
      return <TrackingDetails view={view} />;
  }
}

type OkView = Extract<TrackingView, { state: "ok" }>;

function TrackingDetails({ view }: { view: OkView }) {
  const { repair, business, balance } = view;
  const step = progressStep(repair.status);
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
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {view.photos.map((photo) => (
                <li
                  key={photo.id}
                  className="overflow-hidden rounded-lg border bg-background"
                >
                  <a
                    href={photo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                    className="block aspect-square bg-muted"
                  >
                    {/* Plain <img>: short-lived signed URLs must not be
                        cached by the image optimiser. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.url}
                      alt={photo.caption ?? "Photo of your device"}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="size-full object-cover"
                    />
                  </a>
                  {photo.caption ? (
                    <p className="p-2 text-xs">{photo.caption}</p>
                  ) : null}
                </li>
              ))}
            </ul>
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

      <ContactCard business={business} reference={repair.reference} />

      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Clock className="size-3.5" aria-hidden="true" />
        This link works until {formatDate(view.expires_at)}.
      </p>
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
  children: React.ReactNode;
}) {
  return (
    <div className={cn("grid content-start gap-0.5", wide && "sm:col-span-2")}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function ContactCard({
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

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <Card>
      <CardHeader className="items-center text-center">
        <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted">
          {title.includes("not valid") ? (
            <LinkIcon
              className="size-6 text-muted-foreground"
              aria-hidden="true"
            />
          ) : (
            <CircleAlert
              className="size-6 text-muted-foreground"
              aria-hidden="true"
            />
          )}
        </div>
        <CardTitle className="text-xl">
          <h1>{title}</h1>
        </CardTitle>
        <CardDescription>{body}</CardDescription>
      </CardHeader>
    </Card>
  );
}

function TrackingSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Loading your repair…</span>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Wrench className="size-4" aria-hidden="true" />
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}
