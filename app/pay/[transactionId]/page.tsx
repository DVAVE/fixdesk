import { CircleCheck, CircleX, Clock, Wrench } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/shared/auto-refresh";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import { BackToRepairButton } from "@/features/customer-payments/components/back-to-repair-button";
import { formatMoney } from "@/lib/money";
import {
  confirmTransaction,
  type TransactionState,
} from "@/lib/pesepay/service";
import { uuidSchema } from "@/lib/validation/fields";

/**
 * Where Pesepay sends the customer after paying ("/pay/<transaction id>").
 *
 * Public, like the tracking page. The server asks Pesepay for the real
 * status (the redirect itself proves nothing) and records the payment once.
 */

export const metadata: Metadata = {
  title: "Payment",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function PayReturnPage({
  params,
}: PageProps<"/pay/[transactionId]">) {
  return (
    <div className="min-h-svh bg-muted/40 px-4 py-10">
      <div className="mx-auto grid w-full max-w-md gap-4">
        <Suspense fallback={<PaySkeleton />}>
          <PaymentResult params={params} />
        </Suspense>
        <footer className="text-center text-xs text-muted-foreground">
          Payments by Pesepay · Repair tracking by {siteConfig.name}
        </footer>
      </div>
    </div>
  );
}

async function PaymentResult({
  params,
}: Pick<PageProps<"/pay/[transactionId]">, "params">) {
  const { transactionId } = await params;
  const id = uuidSchema.safeParse(transactionId);
  const result: TransactionState = id.success
    ? await confirmTransaction(id.data)
    : { state: "not_found" };

  const amount =
    result.amount && result.currency
      ? formatMoney(result.amount, result.currency)
      : null;
  const forWhat =
    result.repairReference && result.businessName
      ? ` for repair ${result.repairReference} at ${result.businessName}`
      : "";

  switch (result.state) {
    case "success":
      return (
        <ResultCard
          tone="success"
          title="Payment received"
          body={`Thank you. ${amount ?? "Your payment"}${forWhat} has been paid and recorded. The shop can see it now.`}
        />
      );
    case "pending":
      return (
        <>
          <ResultCard
            tone="pending"
            title="Checking your payment…"
            body={`Pesepay hasn't confirmed ${amount ?? "your payment"}${forWhat} yet. If you approved it on your phone, this usually takes a minute. Don't pay again.`}
          />
          <AutoRefresh />
        </>
      );
    case "failed":
      return (
        <ResultCard
          tone="failed"
          title="Payment not completed"
          body={`${amount ?? "The payment"}${forWhat} was not completed, so nothing was taken. Go back to your repair to try again or pick another way to pay (EcoCash, bank transfer and others), then tell the shop.`}
        />
      );
    case "not_found":
      return (
        <ResultCard
          tone="failed"
          title="Payment not found"
          body="We couldn't find this payment. Go back to your repair to check its balance, or contact the shop."
        />
      );
  }
}

const TONES = {
  success: { icon: CircleCheck, className: "bg-success/15 text-success" },
  pending: { icon: Clock, className: "bg-warning/15 text-warning" },
  failed: { icon: CircleX, className: "bg-destructive/10 text-destructive" },
} as const;

function ResultCard({
  tone,
  title,
  body,
}: {
  tone: keyof typeof TONES;
  title: string;
  body: string;
}) {
  const { icon: Icon, className } = TONES[tone];
  return (
    <Card>
      <CardHeader className="items-center text-center">
        <div
          className={`mx-auto mb-2 flex size-14 items-center justify-center rounded-full ${className}`}
        >
          <Icon className="size-7" aria-hidden="true" />
        </div>
        <CardTitle className="text-xl">
          <h1>{title}</h1>
        </CardTitle>
        <CardDescription>{body}</CardDescription>
      </CardHeader>
      <CardContent className="flex justify-center">
        <BackToRepairButton />
      </CardContent>
    </Card>
  );
}

function PaySkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Checking your payment…</span>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Wrench className="size-4" aria-hidden="true" />
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}
