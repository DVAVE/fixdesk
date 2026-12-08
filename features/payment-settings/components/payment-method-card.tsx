"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
import { Button } from "@/components/ui/button";
import { PAYMENT_OPTION_DISPLAY } from "@/features/customer-payments/constants";
import { type PayableMethod } from "@/features/payments/constants";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { cn } from "@/lib/utils";

import { deletePaymentMethod, savePaymentMethod } from "../actions";
import { type SavedPaymentMethod } from "../queries";
import {
  PAYMENT_METHOD_DETAILS_FIELDS,
  type PaymentMethodDetailsInput,
  paymentMethodDetailsSchema,
  type PaymentMethodDetailsValues,
} from "../schemas";

/**
 * One payment option (EcoCash, bank transfer, ...): shows what customers
 * will see, and lets the owner add, change or remove it.
 */
export function PaymentMethodCard({
  method,
  saved,
  canEdit,
}: {
  method: PayableMethod;
  saved: SavedPaymentMethod | null;
  canEdit: boolean;
}) {
  const display = PAYMENT_OPTION_DISPLAY[method];
  const [editing, setEditing] = useState(false);

  return (
    <div
      className={cn(
        "grid gap-3 rounded-xl border bg-card p-4",
        saved ? "" : "border-dashed",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex size-10 items-center justify-center rounded-md text-sm font-bold",
              display.badgeClassName,
            )}
            aria-hidden="true"
          >
            {display.monogram}
          </span>
          <div>
            <p className="font-semibold">{display.name}</p>
            <p className="text-xs text-muted-foreground">
              {saved ? "Shown to customers" : "Not offered"}
            </p>
          </div>
        </div>
        {canEdit && !editing ? (
          <Button
            type="button"
            variant={saved ? "ghost" : "outline"}
            size="sm"
            onClick={() => setEditing(true)}
          >
            {saved ? (
              <>
                <Pencil aria-hidden="true" /> Edit
              </>
            ) : (
              <>
                <Plus aria-hidden="true" /> Add
              </>
            )}
          </Button>
        ) : null}
      </div>

      {editing ? (
        <MethodForm
          method={method}
          saved={saved}
          onDone={() => setEditing(false)}
        />
      ) : saved ? (
        <dl className="grid gap-1 text-sm">
          {saved.bank_name ? (
            <Row label="Bank">
              {saved.bank_name}
              {saved.branch ? `, ${saved.branch}` : ""}
            </Row>
          ) : null}
          <Row label="Account name">{saved.account_name}</Row>
          <Row label={display.numberLabel}>
            <span className="font-mono">{saved.account_number}</span>
          </Row>
          {saved.instructions ? (
            <Row label="Instructions">
              <span className="whitespace-pre-line">{saved.instructions}</span>
            </Row>
          ) : null}
        </dl>
      ) : null}

      {saved && canEdit && !editing ? (
        <div className="flex justify-end">
          <ConfirmActionButton
            action={() => deletePaymentMethod(method)}
            triggerVariant="ghost"
            triggerClassName="text-destructive"
            title={`Stop offering ${display.name}?`}
            description="Customers will no longer see these details. Payments already made are not affected."
            confirmLabel="Remove"
            destructive
            successMessage={`${display.name} removed.`}
          >
            <Trash2 aria-hidden="true" /> Remove
          </ConfirmActionButton>
        </div>
      ) : null}
    </div>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_1fr] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  );
}

function MethodForm({
  method,
  saved,
  onDone,
}: {
  method: PayableMethod;
  saved: SavedPaymentMethod | null;
  onDone: () => void;
}) {
  const display = PAYMENT_OPTION_DISPLAY[method];
  const isBank = method === "bank_transfer";
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<
    PaymentMethodDetailsInput,
    unknown,
    PaymentMethodDetailsValues
  >({
    resolver: zodResolver(paymentMethodDetailsSchema),
    defaultValues: {
      method,
      accountName: saved?.account_name ?? "",
      accountNumber: saved?.account_number ?? "",
      bankName: saved?.bank_name ?? "",
      branch: saved?.branch ?? "",
      instructions: saved?.instructions ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const result = await savePaymentMethod(form.getValues());
      if (result.ok) {
        toast.success(`${display.name} details saved.`);
        onDone();
      } else {
        setFormError(
          applyServerErrors(
            result,
            form.setError,
            PAYMENT_METHOD_DETAILS_FIELDS,
          ),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  const id = (field: string) => `${method}-${field}`;
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      {isBank ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={id("bank")}
            label="Bank"
            placeholder="e.g. CBZ Bank"
            error={errors.bankName?.message}
            {...form.register("bankName")}
          />
          <TextField
            id={id("branch")}
            label="Branch (optional)"
            error={errors.branch?.message}
            {...form.register("branch")}
          />
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={id("name")}
          label="Account name"
          description="The name customers see when they pay."
          error={errors.accountName?.message}
          {...form.register("accountName")}
        />
        <TextField
          id={id("number")}
          label={display.numberLabel}
          autoComplete="off"
          error={errors.accountNumber?.message}
          {...form.register("accountNumber")}
        />
      </div>
      <TextareaField
        id={id("instructions")}
        label="Instructions for customers (optional)"
        placeholder={
          isBank
            ? "e.g. USD account. Use your repair reference as the payment reference."
            : "e.g. Use Pay Merchant, not Send Money."
        }
        rows={2}
        maxLength={300}
        error={errors.instructions?.message}
        {...form.register("instructions")}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
