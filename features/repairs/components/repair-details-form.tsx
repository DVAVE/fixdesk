"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { CURRENCY_CODES, CURRENCY_LABELS } from "@/lib/money";

import { updateRepairDetails } from "../actions";
import {
  REPAIR_DETAILS_FIELDS,
  repairDetailsSchema,
  type RepairDetailsInput,
  type RepairDetailsValues,
} from "../schemas";

const CURRENCY_OPTIONS = CURRENCY_CODES.map((value) => ({
  value,
  label: CURRENCY_LABELS[value],
}));

/** Fault, diagnosis, estimate and promised date. Read-only once closed. */
export function RepairDetailsForm({
  repairJobId,
  defaultValues,
  closed,
}: {
  repairJobId: string;
  defaultValues: RepairDetailsInput;
  closed: boolean;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RepairDetailsInput, unknown, RepairDetailsValues>({
    resolver: zodResolver(repairDetailsSchema),
    defaultValues,
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await updateRepairDetails(repairJobId, values);
      if (result.ok) {
        toast.success("Repair details saved.");
        // The submitted values become the new baseline for "unsaved changes".
        form.reset(form.getValues());
      } else {
        setFormError(
          applyServerErrors(result, form.setError, REPAIR_DETAILS_FIELDS),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <fieldset disabled={closed} className="grid gap-4">
        <TextareaField
          id="reportedFault"
          label="Fault reported by the customer"
          rows={3}
          error={errors.reportedFault?.message}
          {...form.register("reportedFault")}
        />
        <TextareaField
          id="intakeCondition"
          label="Condition and accessories received"
          rows={2}
          error={errors.intakeCondition?.message}
          {...form.register("intakeCondition")}
        />
        <TextareaField
          id="diagnosis"
          label="Diagnosis"
          rows={4}
          placeholder="What the technician found and what needs to be done."
          error={errors.diagnosis?.message}
          {...form.register("diagnosis")}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            id="estimateAmount"
            label="Estimate"
            inputMode="decimal"
            placeholder="0.00"
            autoComplete="off"
            description="Leave empty if not yet known."
            error={errors.estimateAmount?.message}
            {...form.register("estimateAmount")}
          />
          <SelectField
            id="currency"
            label="Currency"
            options={CURRENCY_OPTIONS}
            error={errors.currency?.message}
            {...form.register("currency")}
          />
          <TextField
            id="promisedAt"
            label="Promised by"
            type="date"
            error={errors.promisedAt?.message}
            {...form.register("promisedAt")}
          />
        </div>
      </fieldset>
      {closed ? (
        <p className="text-sm text-muted-foreground">
          This repair is closed, so its details are read-only.
        </p>
      ) : (
        <div className="flex justify-end">
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? "Saving…" : "Save details"}
          </Button>
        </div>
      )}
    </form>
  );
}
