"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import {
  MAX_AVAILABLE_IN_DAYS,
  MAX_QUANTITY,
  MAX_WARRANTY_DAYS,
  PART_CONDITION_LABELS,
  PART_CONDITIONS,
  type PartCondition,
} from "@/features/parts/constants";
import {
  QUOTE_FIELDS,
  quoteSchema,
  type QuoteInput,
  type QuoteValues,
} from "@/features/parts/schemas";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import {
  CURRENCY_CODES,
  CURRENCY_LABELS,
  type CurrencyCode,
  formatMoney,
  MONEY_PATTERN,
  multiplyAmount,
} from "@/lib/money";

import { submitSupplierQuote } from "../actions";

const CONDITION_OPTIONS = PART_CONDITIONS.map((value) => ({
  value,
  label: PART_CONDITION_LABELS[value],
}));

const CURRENCY_OPTIONS = CURRENCY_CODES.map((value) => ({
  value,
  label: CURRENCY_LABELS[value],
}));

export type ExistingQuote = {
  status: "submitted" | "withdrawn";
  unit_price_text: string | null;
  currency: CurrencyCode;
  quantity: number;
  part_condition: PartCondition;
  available_in_days: number;
  warranty_days: number | null;
  notes: string | null;
};

type QuoteFormProps = {
  partsRequestId: string;
  requestedQuantity: number;
  preferredCondition: PartCondition | null;
  existing: ExistingQuote | null;
};

/** Total preview from the typed price and quantity (exact, in cents). */
function previewTotal(
  unitPrice: string | undefined,
  quantity: string | undefined,
  currency: CurrencyCode,
): string | null {
  const price = (unitPrice ?? "").replace(/[,\s]/g, "");
  if (!MONEY_PATTERN.test(price) || !/^\d{1,3}$/.test(quantity ?? "")) {
    return null;
  }
  return formatMoney(multiplyAmount(price, Number(quantity)), currency);
}

/**
 * Submit, revise or resubmit the supplier's quotation. The repair business
 * sees only the latest version; each change is recorded in the audit log.
 */
export function QuoteForm({
  partsRequestId,
  requestedQuantity,
  preferredCondition,
  existing,
}: QuoteFormProps) {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<QuoteInput, unknown, QuoteValues>({
    resolver: zodResolver(quoteSchema),
    defaultValues: existing
      ? {
          partsRequestId,
          unitPrice: existing.unit_price_text ?? "",
          currency: existing.currency,
          quantity: String(existing.quantity),
          partCondition: existing.part_condition,
          availableInDays: String(existing.available_in_days),
          warrantyDays:
            existing.warranty_days === null
              ? ""
              : String(existing.warranty_days),
          notes: existing.notes ?? "",
        }
      : {
          partsRequestId,
          unitPrice: "",
          currency: "USD",
          quantity: String(requestedQuantity),
          partCondition: preferredCondition ?? ("" as PartCondition),
          availableInDays: "0",
          warrantyDays: "",
          notes: "",
        },
  });
  const { errors, isSubmitting } = form.formState;
  const [unitPrice, quantity, currency] = useWatch({
    control: form.control,
    name: ["unitPrice", "quantity", "currency"],
  });
  const total = previewTotal(unitPrice, quantity, currency ?? "USD");

  const submitLabel = !existing
    ? "Send quotation"
    : existing.status === "withdrawn"
      ? "Send quotation again"
      : "Update quotation";

  // The server receives the raw form fields and validates them again.
  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const values = form.getValues();
      const result = await submitSupplierQuote(values);
      if (result.ok) {
        toast.success(
          existing?.status === "submitted"
            ? "Quotation updated. The repair business sees the new details."
            : "Quotation sent to the repair business.",
        );
        form.reset(values);
      } else {
        setFormError(applyServerErrors(result, form.setError, QUOTE_FIELDS));
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormAlert message={formError} />
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField
          id="unitPrice"
          label="Price per unit"
          inputMode="decimal"
          autoComplete="off"
          placeholder="e.g. 45.00"
          error={errors.unitPrice?.message}
          {...form.register("unitPrice")}
        />
        <SelectField
          id="currency"
          label="Currency"
          options={CURRENCY_OPTIONS}
          error={errors.currency?.message}
          {...form.register("currency")}
        />
        <TextField
          id="quantity"
          label="Quantity"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_QUANTITY}
          description={`Requested: ${requestedQuantity}`}
          error={errors.quantity?.message}
          {...form.register("quantity")}
        />
      </div>

      <p className="text-sm" aria-live="polite">
        <span className="text-muted-foreground">Total: </span>
        <span className="font-semibold tabular-nums">{total ?? "—"}</span>
      </p>

      <SelectField
        id="partCondition"
        label="Condition of the part"
        placeholder="Choose…"
        options={CONDITION_OPTIONS}
        error={errors.partCondition?.message}
        {...form.register("partCondition")}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="availableInDays"
          label="Ready in (days)"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_AVAILABLE_IN_DAYS}
          description="0 if it is in stock now."
          error={errors.availableInDays?.message}
          {...form.register("availableInDays")}
        />
        <TextField
          id="warrantyDays"
          label="Warranty in days (optional)"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_WARRANTY_DAYS}
          description="Leave empty if there is no warranty."
          error={errors.warrantyDays?.message}
          {...form.register("warrantyDays")}
        />
      </div>

      <TextareaField
        id="notes"
        label="Notes for the repair business (optional)"
        rows={3}
        maxLength={1000}
        description="Delivery or collection, brand of the part, or anything else they should know."
        error={errors.notes?.message}
        {...form.register("notes")}
      />

      <Button
        type="submit"
        disabled={isSubmitting}
        className="sm:justify-self-start"
      >
        {isSubmitting ? "Sending…" : submitLabel}
      </Button>
    </form>
  );
}
