"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { Button } from "@/components/ui/button";
import {
  type NoticeMethod,
  PAYMENT_METHOD_LABELS,
} from "@/features/payments/constants";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { type CurrencyCode } from "@/lib/money";

import { submitPaymentNotice } from "../actions";
import {
  PAYMENT_NOTICE_FIELDS,
  type PaymentNoticeInput,
  paymentNoticeSchema,
  type PaymentNoticeValues,
  type PaymentTarget,
} from "../schemas";

/**
 * "I've paid": the customer tells the shop about a payment they made by
 * EcoCash, bank transfer, etc. The shop checks it and confirms it, which
 * records the payment (and lets the repair go ahead if it was the deposit).
 */
export function PaymentNoticeForm({
  target,
  currency,
  methods,
  defaultMethod,
  defaultAmount,
  onDone,
}: {
  target: PaymentTarget;
  currency: CurrencyCode;
  methods: readonly NoticeMethod[];
  defaultMethod: NoticeMethod;
  defaultAmount: string;
  onDone: () => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PaymentNoticeInput, unknown, PaymentNoticeValues>({
    resolver: zodResolver(paymentNoticeSchema),
    defaultValues: {
      method: defaultMethod,
      amount: defaultAmount,
      reference: "",
      note: "",
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const result = await submitPaymentNotice(target, form.getValues());
      if (result.ok) {
        toast.success("Thanks! The shop has been told about your payment.");
        onDone();
      } else {
        setFormError(
          applyServerErrors(result, form.setError, PAYMENT_NOTICE_FIELDS),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="notice-method"
          label="How did you pay?"
          options={methods.map((value) => ({
            value,
            label: PAYMENT_METHOD_LABELS[value],
          }))}
          error={errors.method?.message}
          {...form.register("method")}
        />
        <TextField
          id="notice-amount"
          label={`Amount paid (${currency})`}
          inputMode="decimal"
          autoComplete="off"
          error={errors.amount?.message}
          {...form.register("amount")}
        />
      </div>
      <TextField
        id="notice-reference"
        label="Transaction reference"
        description="The ID in your confirmation SMS or bank receipt, so the shop can find your payment."
        autoComplete="off"
        maxLength={60}
        error={errors.reference?.message}
        {...form.register("reference")}
      />
      <TextareaField
        id="notice-note"
        label="Message to the shop (optional)"
        rows={2}
        maxLength={300}
        error={errors.note?.message}
        {...form.register("note")}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Sending…" : "Tell the shop I've paid"}
        </Button>
      </div>
    </form>
  );
}
