"use client";

import { useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { voidPayment } from "../actions";
import { MAX_VOID_REASON_LENGTH, MIN_VOID_REASON_LENGTH } from "../constants";

/**
 * Voids a payment after asking for a reason. Voided payments stay in the
 * list (struck through) and stop counting towards the balance.
 */
export function VoidPaymentButton({
  paymentId,
  description,
}: {
  paymentId: string;
  /** e.g. "Deposit of USD 40.00 (Cash)". */
  description: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (reason.trim().length < MIN_VOID_REASON_LENGTH) {
      setError(
        `Say why this payment is being voided (at least ${MIN_VOID_REASON_LENGTH} characters).`,
      );
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await voidPayment({ paymentId, reason });
      if (result.ok) {
        toast.success("Payment voided.");
        setOpen(false);
        setReason("");
      } else {
        setError(result.message);
      }
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          Void
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form onSubmit={(event) => void submit(event)} className="grid gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>Void this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {description}. The record stays in the list, marked void, and no
              longer counts towards the balance. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormAlert message={error} />
          <TextareaField
            id={`void-reason-${paymentId}`}
            label="Reason"
            rows={2}
            maxLength={MAX_VOID_REASON_LENGTH}
            placeholder="e.g. Recorded twice by mistake"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Go back</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Voiding…" : "Void payment"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
