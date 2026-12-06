"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/forms/form-alert";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { createCustomer, updateCustomer } from "../actions";
import {
  CUSTOMER_FIELDS,
  customerSchema,
  type CustomerInput,
  type CustomerValues,
} from "../schemas";

type CustomerFormProps =
  | { mode: "create"; cancelHref: string }
  | {
      mode: "edit";
      customerId: string;
      defaultValues: CustomerInput;
      cancelHref: string;
    };

export function CustomerForm(props: CustomerFormProps) {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<CustomerInput, unknown, CustomerValues>({
    resolver: zodResolver(customerSchema),
    defaultValues:
      props.mode === "edit"
        ? props.defaultValues
        : { fullName: "", phone: "", email: "", notes: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result =
        props.mode === "edit"
          ? await updateCustomer(props.customerId, values)
          : await createCustomer(values);
      // On success the action redirects, so only failures return here.
      if (result && !result.ok) {
        setFormError(applyServerErrors(result, form.setError, CUSTOMER_FIELDS));
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormAlert message={formError} />
      <TextField
        id="fullName"
        label="Full name"
        autoComplete="off"
        error={errors.fullName?.message}
        {...form.register("fullName")}
      />
      <TextField
        id="phone"
        label="Phone number"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        placeholder="0771 234 567"
        description="Used to find the customer and, later, to share repair updates."
        error={errors.phone?.message}
        {...form.register("phone")}
      />
      <TextField
        id="email"
        label="Email (optional)"
        type="email"
        inputMode="email"
        autoComplete="off"
        error={errors.email?.message}
        {...form.register("email")}
      />
      <TextareaField
        id="notes"
        label="Notes (optional)"
        rows={3}
        description="Internal only. Do not record device PINs or passwords."
        error={errors.notes?.message}
        {...form.register("notes")}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button asChild variant="outline">
          <Link href={props.cancelHref}>Cancel</Link>
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Saving…"
            : props.mode === "edit"
              ? "Save changes"
              : "Add customer"}
        </Button>
      </div>
    </form>
  );
}
