"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { type CurrencyCode, formatMoney } from "@/lib/money";

import { recordPayment } from "../actions";
import {
  MAX_PAYMENT_NOTES_LENGTH,
  MAX_PAYMENT_REFERENCE_LENGTH,
  PAYMENT_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
  MANUAL_PAYMENT_METHODS,
  type PaymentKind,
} from "../constants";
import {
  RECORD_PAYMENT_FIELDS,
  recordPaymentSchema,
  type RecordPaymentInput,
  type RecordPaymentValues,
} from "../schemas";

const METHOD_OPTIONS = MANUAL_PAYMENT_METHODS.map((value) => ({
  value,
  label: PAYMENT_METHOD_LABELS[value],
}));

type RecordPaymentFormProps = {
  repairJobId: string;
  currency: CurrencyCode;
  /** Kinds allowed for this repair (only refunds once cancelled). */
  kinds: readonly PaymentKind[];
  /** Balance due as decimal text, or null when there is no estimate. */
  balanceDue: string | null;
};

/**
 * Records a deposit, payment or refund. A fresh payment key per submission
 * means a double click or a retry after a network error records it once.
 */
export function RecordPaymentForm({
  repairJobId,
  currency,
  kinds,
  balanceDue,
}: RecordPaymentFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [initialKey] = useState(() => crypto.randomUUID());
  const defaults = (paymentKey: string): RecordPaymentInput => ({
    repairJobId,
    paymentKey,
    kind: kinds[0] ?? "payment",
    method: "cash",
    amount: "",
    reference: "",
    notes: "",
  });

  const form = useForm<RecordPaymentInput, unknown, RecordPaymentValues>({
    resolver: zodResolver(recordPaymentSchema),
    defaultValues: defaults(initialKey),
  });
  const { errors, isSubmitting } = form.formState;
  const kind = useWatch({ control: form.control, name: "kind" });

  const showBalance =
    balanceDue !== null && kind !== "refund" && /[1-9]/.test(balanceDue);

  // The server receives the raw form fields and validates them again.
  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const values = form.getValues();
      const result = await recordPayment(values);
      if (result.ok) {
        toast.success(
          result.data.alreadyRecorded
            ? "This payment was already recorded."
            : `${PAYMENT_KIND_LABELS[values.kind as PaymentKind] ?? "Payment"} recorded.`,
        );
        // New key: the next submission is a new payment.
        form.reset({ ...defaults(crypto.randomUUID()), kind: values.kind });
      } else {
        setFormError(
          applyServerErrors(result, form.setError, RECORD_PAYMENT_FIELDS),
        );
      }
    } catch {
      // The key is kept, so retrying cannot record the payment twice.
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <div className="grid content-start gap-4 sm:grid-cols-2">
        <SelectField
          id="payment-kind"
          label="Type"
          options={kinds.map((value) => ({
            value,
            label: PAYMENT_KIND_LABELS[value],
          }))}
          error={errors.kind?.message}
          {...form.register("kind")}
        />
        <div className="grid content-start gap-2">
          <TextField
            id="payment-amount"
            label={`Amount (${currency})`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            error={errors.amount?.message}
            {...form.register("amount")}
          />
          {showBalance ? (
            <p className="text-xs text-muted-foreground">
              Balance due: {formatMoney(balanceDue, currency)}.{" "}
              <button
                type="button"
                className="font-medium text-primary underline-offset-2 hover:underline"
                onClick={() =>
                  form.setValue("amount", balanceDue ?? "", {
                    shouldValidate: form.formState.isSubmitted,
                  })
                }
              >
                Use full balance
              </button>
            </p>
          ) : null}
        </div>
        <SelectField
          id="payment-method"
          label="Method"
          options={METHOD_OPTIONS}
          error={errors.method?.message}
          {...form.register("method")}
        />
        <TextField
          id="payment-reference"
          label="Transaction reference (optional)"
          placeholder="e.g. EcoCash ID"
          autoComplete="off"
          maxLength={MAX_PAYMENT_REFERENCE_LENGTH}
          error={errors.reference?.message}
          {...form.register("reference")}
        />
      </div>
      <TextField
        id="payment-notes"
        label="Notes (optional, staff only)"
        autoComplete="off"
        maxLength={MAX_PAYMENT_NOTES_LENGTH}
        error={errors.notes?.message}
        {...form.register("notes")}
      />
      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Recording…"
            : `Record ${(PAYMENT_KIND_LABELS[kind as PaymentKind] ?? "payment").toLowerCase()}`}
        </Button>
      </div>
    </form>
  );
}
