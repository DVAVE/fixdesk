import { formatDateTime } from "@/lib/format";
import { type CurrencyCode, formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { PAYMENT_KIND_LABELS, PAYMENT_METHOD_LABELS } from "../constants";
import type { RepairPayment } from "../queries";
import { PaymentKindBadge, VoidedBadge } from "./payment-badges";
import { VoidPaymentButton } from "./void-payment-button";

/** Payments of one repair, newest first. Voided ones stay, struck through. */
export function RepairPaymentsList({
  payments,
  canVoid,
}: {
  payments: RepairPayment[];
  canVoid: boolean;
}) {
  if (payments.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
    );
  }

  return (
    <ul className="grid gap-2">
      {payments.map((payment) => {
        const voided = payment.voided_at !== null;
        const amount = formatMoney(
          payment.amount_text,
          payment.currency as CurrencyCode,
        );
        return (
          <li
            key={payment.id}
            className="grid gap-1 rounded-lg border bg-background px-3 py-2 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <PaymentKindBadge kind={payment.kind} />
                {voided ? <VoidedBadge /> : null}
                <span
                  className={cn(
                    "font-medium tabular-nums",
                    voided && "text-muted-foreground line-through",
                  )}
                >
                  {payment.kind === "refund" ? "− " : ""}
                  {amount}
                </span>
              </div>
              {canVoid && !voided ? (
                <VoidPaymentButton
                  paymentId={payment.id}
                  description={`${PAYMENT_KIND_LABELS[payment.kind]} of ${amount} (${PAYMENT_METHOD_LABELS[payment.method]})`}
                />
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {PAYMENT_METHOD_LABELS[payment.method]}
              {payment.reference ? (
                <>
                  {" · "}
                  <span className="font-mono">{payment.reference}</span>
                </>
              ) : null}
              {" · "}
              {formatDateTime(payment.recorded_at)} ·{" "}
              {payment.recorded_by_profile?.full_name || "Team member"}
            </p>
            {payment.notes ? (
              <p className="text-xs whitespace-pre-line">{payment.notes}</p>
            ) : null}
            {voided ? (
              <p className="text-xs text-muted-foreground">
                Voided {formatDateTime(payment.voided_at)} by{" "}
                {payment.voided_by_profile?.full_name || "a team member"}:{" "}
                {payment.void_reason}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
