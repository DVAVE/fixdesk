"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { updateBusinessDetails } from "../actions";
import {
  BUSINESS_DETAILS_FIELDS,
  businessDetailsSchema,
  type BusinessDetailsInput,
} from "../schemas";

type BusinessDetailsFormProps = {
  defaultValues: BusinessDetailsInput;
  /** Only the owner may change these (enforced by RLS). */
  canEdit: boolean;
};

export function BusinessDetailsForm({
  defaultValues,
  canEdit,
}: BusinessDetailsFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<BusinessDetailsInput>({
    resolver: zodResolver(businessDetailsSchema),
    defaultValues,
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const values = form.getValues();
      const result = await updateBusinessDetails(values);
      if (result.ok) {
        toast.success("Business details saved.");
        form.reset(values);
      } else {
        setFormError(
          applyServerErrors(result, form.setError, BUSINESS_DETAILS_FIELDS),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormAlert message={formError} />
      <fieldset disabled={!canEdit} className="grid gap-5">
        <TextField
          id="businessName"
          label="Business name"
          autoComplete="organization"
          description="Customers see this on tracking links and emails."
          error={errors.name?.message}
          {...form.register("name")}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            id="businessPhone"
            label="Phone number"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            error={errors.phone?.message}
            {...form.register("phone")}
          />
          <TextField
            id="businessEmail"
            label="Email (optional)"
            type="email"
            inputMode="email"
            autoComplete="email"
            error={errors.email?.message}
            {...form.register("email")}
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            id="businessCity"
            label="Town or city"
            autoComplete="address-level2"
            error={errors.city?.message}
            {...form.register("city")}
          />
          <TextField
            id="businessAddress"
            label="Address (optional)"
            autoComplete="street-address"
            error={errors.address?.message}
            {...form.register("address")}
          />
        </div>
      </fieldset>
      {canEdit ? (
        <Button
          type="submit"
          disabled={isSubmitting || !isDirty}
          className="sm:justify-self-start"
        >
          {isSubmitting ? "Saving…" : "Save business details"}
        </Button>
      ) : null}
    </form>
  );
}
