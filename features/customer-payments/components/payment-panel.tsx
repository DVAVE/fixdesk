"use client";

import {
  ArrowRight,
  CircleAlert,
  Clock,
  CreditCard,
  Lock,
  ReceiptText,
  ShieldCheck,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";

import { CopyButton } from "@/components/shared/copy-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  type NoticeMethod,
  type PayableMethod,
  PAYMENT_METHOD_LABELS,
} from "@/features/payments/constants";
import {
  type CustomerPaymentMethod,
  type CustomerPaymentNotice,
} from "@/features/tracking/schemas";
import { formatDateTime } from "@/lib/format";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { type CurrencyCode, formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { startOnlinePayment } from "../actions";
import { PAY_RETURN_STORAGE_KEY, PAYMENT_OPTION_DISPLAY } from "../constants";
import { type PaymentTarget } from "../schemas";
import { PaymentNoticeForm } from "./payment-notice-form";

export type PaymentPanelProps = {
  target: PaymentTarget;
  reference: string;
  businessName: string;
  currency: CurrencyCode;
  /** Balance still due (decimal text, above zero). */
  balanceDue: string;
  /** Deposit still needed before work starts, or null. */
  depositOutstanding: string | null;
  pesepay: boolean;
  methods: CustomerPaymentMethod[];
  notices: CustomerPaymentNotice[];
};

/**
 * "Pay for your repair": choose how much, pay online with Pesepay (first
 * choice when the shop has it) or with EcoCash, OneMoney, InnBucks, O'mari or
 * a bank transfer, then tell the shop. If Pesepay fails the other options
 * open automatically.
 */
export function PaymentPanel(props: PaymentPanelProps) {
  const {
    target,
    reference,
    businessName,
    currency,
    balanceDue,
    depositOutstanding,
    pesepay,
    methods,
    notices,
  } = props;

  const amountChoices = [
    ...(depositOutstanding && depositOutstanding !== balanceDue
      ? [{ key: "deposit", label: "Deposit", amount: depositOutstanding }]
      : []),
    {
      key: "full",
      label: depositOutstanding === balanceDue ? "Deposit" : "Full balance",
      amount: balanceDue,
    },
  ];
  const [amount, setAmount] = useState(amountChoices[0]!.amount);
  const [pesepayError, setPesepayError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [selected, setSelected] = useState<PayableMethod | null>(
    pesepay ? null : (methods[0]?.method ?? null),
  );
  const [noticeOpen, setNoticeOpen] = useState(false);
  const otherWaysRef = useRef<HTMLDivElement>(null);

  const pesepayUsable = pesepay && pesepayError === null;
  const pending = notices.filter((notice) => notice.status === "pending");
  const noticeMethods: NoticeMethod[] = [
    ...methods.map((method) => method.method),
    ...(pesepay ? (["pesepay"] as const) : []),
  ];
  const chosen = methods.find((method) => method.method === selected) ?? null;

  function showOtherWays() {
    if (!selected && methods[0]) setSelected(methods[0].method);
    otherWaysRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function payOnline() {
    setPesepayError(null);
    setRedirecting(true);
    try {
      const result = await startOnlinePayment({ target, amount });
      if (result.ok) {
        try {
          window.sessionStorage.setItem(
            PAY_RETURN_STORAGE_KEY,
            window.location.pathname,
          );
        } catch {
          // Private mode: the return page still links to My repairs.
        }
        window.location.assign(result.data.redirectUrl);
        return;
      }
      setPesepayError(result.message);
    } catch {
      setPesepayError(NETWORK_ERROR_MESSAGE);
    }
    setRedirecting(false);
    if (methods[0]) setSelected((current) => current ?? methods[0]!.method);
  }

  return (
    <section
      aria-labelledby="pay-heading"
      className="overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      {/* Header: what is owed, and why it matters now. */}
      <div
        className={cn(
          "grid gap-1 border-b px-5 py-4",
          depositOutstanding
            ? "bg-warning/10 dark:bg-warning/15"
            : "bg-accent/60",
        )}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="pay-heading" className="text-lg font-semibold">
            Pay for your repair
          </h2>
          <p className="text-sm text-muted-foreground">
            Balance{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatMoney(balanceDue, currency)}
            </span>
          </p>
        </div>
        {depositOutstanding ? (
          <p className="flex items-start gap-1.5 text-sm">
            <Lock
              className="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden="true"
            />
            <span>
              <strong>
                A deposit of {formatMoney(depositOutstanding, currency)} is
                needed before {businessName} starts the repair.
              </strong>{" "}
              Once it is paid and confirmed, work on your device goes ahead.
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Pay now or when you collect your device.
          </p>
        )}
      </div>

      <div className="grid gap-6 px-5 py-5">
        {pending.length > 0 ? (
          <Alert>
            <Clock aria-hidden="true" />
            <AlertTitle>Waiting for the shop to confirm</AlertTitle>
            <AlertDescription>
              You told the shop you paid{" "}
              {pending
                .map(
                  (notice) =>
                    `${formatMoney(notice.amount, currency)} by ${PAYMENT_METHOD_LABELS[notice.method]}`,
                )
                .join(" and ")}
              . They will confirm it once they see it.
            </AlertDescription>
          </Alert>
        ) : null}

        {/* 1. How much */}
        <Step number={1} title="How much do you want to pay?">
          <div
            role="radiogroup"
            aria-label="Amount to pay"
            className="grid gap-2 sm:grid-cols-2"
          >
            {amountChoices.map((choice) => {
              const active = amount === choice.amount;
              return (
                <button
                  key={choice.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setAmount(choice.amount)}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-lg border-2 px-4 py-3 text-left transition-colors",
                    active
                      ? "border-primary bg-accent"
                      : "border-border hover:border-primary/40",
                  )}
                >
                  <span className="text-sm text-muted-foreground">
                    {choice.label}
                  </span>
                  <span className="text-lg font-semibold tabular-nums">
                    {formatMoney(choice.amount, currency)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            Use reference{" "}
            <span className="font-mono font-semibold text-foreground">
              {reference}
            </span>
            <CopyButton value={reference} label="Reference" />
          </p>
        </Step>

        {/* 2. How to pay */}
        <Step number={2} title="Choose how to pay">
          {pesepay ? (
            <div
              className={cn(
                "relative overflow-hidden rounded-xl border-2 p-4",
                pesepayUsable
                  ? "border-primary bg-gradient-to-br from-primary/10 via-card to-card"
                  : "border-dashed border-border bg-muted/40",
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1">
                  <p className="flex items-center gap-2 font-semibold">
                    <CreditCard
                      className="size-5 text-primary"
                      aria-hidden="true"
                    />
                    Pay online now
                    {pesepayUsable ? (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[0.6875rem] font-medium text-primary-foreground">
                        Fastest
                      </span>
                    ) : null}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    EcoCash, OneMoney, InnBucks or card through Pesepay. The
                    shop sees it straight away; no need to tell them.
                  </p>
                </div>
              </div>
              {pesepayError ? (
                <Alert variant="destructive" className="mt-3">
                  <CircleAlert aria-hidden="true" />
                  <AlertTitle>Online payment didn&apos;t start</AlertTitle>
                  <AlertDescription>{pesepayError}</AlertDescription>
                </Alert>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="lg"
                  onClick={payOnline}
                  disabled={redirecting}
                >
                  {redirecting
                    ? "Opening Pesepay…"
                    : pesepayError
                      ? `Try again: ${formatMoney(amount, currency)}`
                      : `Pay ${formatMoney(amount, currency)} online`}
                  {redirecting ? null : <ArrowRight aria-hidden="true" />}
                </Button>
                {methods.length > 0 ? (
                  <Button type="button" variant="ghost" onClick={showOtherWays}>
                    Select another option
                  </Button>
                ) : null}
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                You pay on Pesepay&apos;s secure page. FixDesk never sees your
                PIN or card.
              </p>
            </div>
          ) : null}

          {methods.length > 0 ? (
            <div ref={otherWaysRef} className="grid scroll-mt-4 gap-3">
              {pesepay ? (
                <p className="flex items-center gap-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <span className="h-px flex-1 bg-border" aria-hidden="true" />
                  or pay another way
                  <span className="h-px flex-1 bg-border" aria-hidden="true" />
                </p>
              ) : null}
              <div
                role="radiogroup"
                aria-label="Payment option"
                className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
              >
                {methods.map((method) => {
                  const display = PAYMENT_OPTION_DISPLAY[method.method];
                  const active = selected === method.method;
                  return (
                    <button
                      key={method.method}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelected(method.method)}
                      className={cn(
                        "flex flex-col items-start gap-2 rounded-lg border-2 p-3 text-left transition-colors",
                        active
                          ? display.selectedClassName
                          : "border-border hover:border-foreground/20",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-9 items-center justify-center rounded-md text-sm font-bold",
                          display.badgeClassName,
                        )}
                        aria-hidden="true"
                      >
                        {display.monogram}
                      </span>
                      <span className="grid">
                        <span className="text-sm font-semibold">
                          {display.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {display.kind}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {chosen ? (
                <ManualDetails
                  method={chosen}
                  amount={amount}
                  currency={currency}
                  reference={reference}
                />
              ) : null}
            </div>
          ) : !pesepay || pesepayError ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              {businessName} hasn&apos;t added payment details yet. Pay at the
              shop, or call or WhatsApp them below to ask how to pay.
            </p>
          ) : null}
        </Step>

        {/* 3. Tell the shop */}
        {noticeMethods.length > 0 ? (
          <Step number={3} title="Already paid? Tell the shop">
            {noticeOpen ? (
              <div className="rounded-lg border bg-background p-4">
                <PaymentNoticeForm
                  target={target}
                  currency={currency}
                  methods={noticeMethods}
                  defaultMethod={selected ?? noticeMethods[0]!}
                  defaultAmount={amount}
                  onDone={() => setNoticeOpen(false)}
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-4">
                <p className="text-sm text-muted-foreground">
                  Paid by mobile money or bank? Send the shop your transaction
                  reference so they can confirm it and carry on with your
                  repair.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setNoticeOpen(true)}
                >
                  <ReceiptText aria-hidden="true" />
                  I&apos;ve paid
                </Button>
              </div>
            )}
          </Step>
        ) : null}

        {notices.length > 0 ? (
          <NoticeList notices={notices} currency={currency} />
        ) : null}
      </div>
    </section>
  );
}

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span
          className="flex size-6 items-center justify-center rounded-full bg-foreground text-xs text-background"
          aria-hidden="true"
        >
          {number}
        </span>
        {title}
      </h3>
      {children}
    </div>
  );
}

function ManualDetails({
  method,
  amount,
  currency,
  reference,
}: {
  method: CustomerPaymentMethod;
  amount: string;
  currency: CurrencyCode;
  reference: string;
}) {
  const display = PAYMENT_OPTION_DISPLAY[method.method];
  const rows: { label: string; value: string; copy?: boolean }[] = [
    ...(method.bank_name ? [{ label: "Bank", value: method.bank_name }] : []),
    ...(method.branch ? [{ label: "Branch", value: method.branch }] : []),
    { label: "Account name", value: method.account_name },
    { label: display.numberLabel, value: method.account_number, copy: true },
    {
      label: "Amount",
      value: formatMoney(amount, currency) ?? amount,
    },
    { label: "Reference", value: reference, copy: true },
  ];
  return (
    <div
      className="grid gap-3 rounded-lg border bg-background p-4"
      aria-live="polite"
    >
      <p className="text-sm font-semibold">Pay with {display.name}</p>
      <dl className="grid gap-2 text-sm">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 border-b border-dashed pb-2 last:border-0 last:pb-0"
          >
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="flex items-center gap-1 text-right font-medium break-all">
              <span className={row.copy ? "font-mono" : undefined}>
                {row.value}
              </span>
              {row.copy ? (
                <CopyButton value={row.value} label={row.label} />
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {method.instructions ? (
        <p className="rounded-md bg-muted p-3 text-sm whitespace-pre-line">
          {method.instructions}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        After paying, keep your confirmation message and tell the shop below.
      </p>
    </div>
  );
}

const NOTICE_STATUS = {
  pending: {
    label: "Waiting for shop",
    className: "bg-warning/15 text-warning",
  },
  confirmed: {
    label: "Confirmed",
    className: "bg-success/15 text-success",
  },
  rejected: {
    label: "Not found by shop",
    className: "bg-destructive/10 text-destructive",
  },
} as const;

function NoticeList({
  notices,
  currency,
}: {
  notices: CustomerPaymentNotice[];
  currency: CurrencyCode;
}) {
  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-semibold">
        Payments you told the shop about
      </h3>
      <ul className="grid gap-2">
        {notices.map((notice, index) => {
          const status = NOTICE_STATUS[notice.status];
          return (
            <li
              key={index}
              className="grid gap-1 rounded-lg border bg-background p-3 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium tabular-nums">
                    {formatMoney(notice.amount, currency)}
                  </span>{" "}
                  by {PAYMENT_METHOD_LABELS[notice.method]}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    status.className,
                  )}
                >
                  {status.label}
                </span>
              </div>
              <time
                dateTime={notice.created_at}
                className="text-xs text-muted-foreground"
              >
                {formatDateTime(notice.created_at)}
              </time>
              {notice.status === "rejected" && notice.review_note ? (
                <p className="text-xs">
                  <span className="font-medium">Shop said:</span>{" "}
                  {notice.review_note}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
