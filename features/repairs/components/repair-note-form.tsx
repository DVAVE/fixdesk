"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { type z } from "zod";

import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { cn } from "@/lib/utils";

import { addRepairNote } from "../actions";
import { repairNoteSchema, type RepairNoteInput } from "../schemas";

const VISIBILITY_OPTIONS = [
  {
    value: "internal",
    label: "Internal note",
    hint: "Only your team sees this.",
  },
  {
    value: "customer",
    label: "Customer update",
    hint: "Will be shown on the customer's tracking page (Phase 5).",
  },
] as const;

/** Adds an internal note or a customer-facing update. Notes cannot be edited. */
export function RepairNoteForm({ repairJobId }: { repairJobId: string }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<
    RepairNoteInput,
    unknown,
    z.output<typeof repairNoteSchema>
  >({
    resolver: zodResolver(repairNoteSchema),
    defaultValues: { repairJobId, visibility: "internal", body: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const visibility = useWatch({ control: form.control, name: "visibility" });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await addRepairNote(values);
      if (result.ok) {
        toast.success(
          values.visibility === "customer"
            ? "Customer update added."
            : "Note added.",
        );
        form.reset({ repairJobId, visibility: values.visibility, body: "" });
      } else {
        setFormError(
          applyServerErrors(result, form.setError, ["visibility", "body"]),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">Who can see this note?</legend>
        {VISIBILITY_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              visibility === option.value
                ? "border-primary bg-accent"
                : "hover:bg-muted",
            )}
          >
            <input
              type="radio"
              value={option.value}
              className="mt-0.5 size-4 accent-primary"
              {...form.register("visibility")}
            />
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">{option.label}</span>
              <span className="text-xs text-muted-foreground">
                {option.hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <TextareaField
        id="note-body"
        label={visibility === "customer" ? "Update for the customer" : "Note"}
        rows={3}
        maxLength={2000}
        error={errors.body?.message}
        {...form.register("body")}
      />
      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Adding…" : "Add note"}
        </Button>
      </div>
    </form>
  );
}
