"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

import { confirmPaymentNotice, rejectPaymentNotice } from "../actions";
import { PAYMENT_METHOD_LABELS } from "../constants";
import { type PaymentNoticeRow } from "../queries";

const STATUS_STYLES = {
  pending: {
    label: "Waiting for you",
    className: "bg-warning/15 text-warning",
  },
  confirmed: { label: "Confirmed", className: "bg-success/15 text-success" },
  rejected: {
    label: "Rejected",
    className: "bg-destructive/10 text-destructive",
  },
} as const;

/**
 * Customers' "I've paid" notices. Check your EcoCash / bank statement for
 * the reference, then confirm (records the payment) or reject with a reason
 * the customer will see.
 */
export function PaymentNoticesList({
  notices,
  showRepair = false,
}: {
  notices: PaymentNoticeRow[];
  /** On the Payments page: link each notice to its repair. */
  showRepair?: boolean;
}) {
  return (
    <ul className="grid gap-3">
      {notices.map((notice) => (
        <NoticeItem key={notice.id} notice={notice} showRepair={showRepair} />
      ))}
    </ul>
  );
}

function NoticeItem({
  notice,
  showRepair,
}: {
  notice: PaymentNoticeRow;
  showRepair: boolean;
}) {
  const [mode, setMode] = useState<"idle" | "confirm" | "reject">("idle");
  const [amount, setAmount] = useState(notice.amount_text ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const status =
    STATUS_STYLES[notice.status as keyof typeof STATUS_STYLES] ??
    STATUS_STYLES.pending;
  const money = formatMoney(notice.amount_text, notice.currency);

  async function run() {
    setBusy(true);
    setError(null);
    setFieldError(undefined);
    try {
      const result =
        mode === "confirm"
          ? await confirmPaymentNotice({
              noticeId: notice.id,
              amount: amount === notice.amount_text ? undefined : amount,
            })
          : await rejectPaymentNotice({ noticeId: notice.id, reason });
      if (result.ok) {
        toast.success(
          mode === "confirm"
            ? "Payment confirmed and recorded."
            : "Notice rejected. The customer can see your reason.",
        );
        setMode("idle");
      } else {
        setError(result.message);
        setFieldError(
          result.fieldErrors?.amount?.[0] ?? result.fieldErrors?.reason?.[0],
        );
      }
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="grid gap-3 rounded-lg border bg-background p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <span>
            <span className="font-semibold tabular-nums">{money}</span> by{" "}
            {PAYMENT_METHOD_LABELS[notice.method]}
            {showRepair && notice.repair ? (
              <>
                {" "}
                for{" "}
                <Link
                  href={`/repairs/${notice.repair_job_id}`}
                  className="font-mono font-medium hover:text-primary hover:underline"
                >
                  {notice.repair.reference}
                </Link>
              </>
            ) : null}
          </span>
          <span className="text-xs text-muted-foreground">
            Reference{" "}
            <span className="font-mono text-foreground">
              {notice.reference ?? "none given"}
            </span>{" "}
            · sent {formatDateTime(notice.created_at)}
          </span>
          {notice.note ? (
            <p className="text-xs whitespace-pre-line">
              <span className="font-medium">Customer said:</span> {notice.note}
            </p>
          ) : null}
          {notice.status === "rejected" && notice.review_note ? (
            <p className="text-xs text-muted-foreground">
              Your reason: {notice.review_note}
            </p>
          ) : null}
        </div>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-medium",
            status.className,
          )}
        >
          {status.label}
        </span>
      </div>

      {notice.status === "pending" && mode === "idle" ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMode("reject")}
          >
            <X aria-hidden="true" /> Not received
          </Button>
          <Button type="button" size="sm" onClick={() => setMode("confirm")}>
            <Check aria-hidden="true" /> Confirm payment
          </Button>
        </div>
      ) : null}

      {mode !== "idle" ? (
        <form
          noValidate
          className="grid gap-3 border-t pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <FormAlert message={error} />
          {mode === "confirm" ? (
            <TextField
              id={`notice-${notice.id}-amount`}
              label={`Amount received (${notice.currency})`}
              description="Change it if you received a different amount."
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              error={fieldError}
            />
          ) : (
            <TextField
              id={`notice-${notice.id}-reason`}
              label="Reason (the customer will see this)"
              placeholder="e.g. No payment with this reference has arrived yet."
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              error={fieldError}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setMode("idle");
                setError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={busy}
              variant={mode === "reject" ? "destructive" : "default"}
            >
              {busy
                ? "Saving…"
                : mode === "confirm"
                  ? "Record payment"
                  : "Reject notice"}
            </Button>
          </div>
        </form>
      ) : null}
    </li>
  );
}
