"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Store, Wrench } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { type z } from "zod";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";

import { registerOrganisation } from "../actions";
import { registerOrganisationSchema } from "../schemas";

const NETWORK_ERROR_MESSAGE =
  "Could not reach the server. Check your connection and try again.";

const KIND_OPTIONS = [
  {
    value: "repair_business",
    title: "Repair business",
    description: "I repair phones or computers and manage repair jobs.",
    icon: Wrench,
  },
  {
    value: "supplier",
    title: "Parts supplier",
    description: "I supply replacement parts and send quotations.",
    icon: Store,
  },
] as const;

export function RegisterOrganisationForm() {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<
    z.input<typeof registerOrganisationSchema>,
    unknown,
    z.output<typeof registerOrganisationSchema>
  >({
    resolver: zodResolver(registerOrganisationSchema),
    defaultValues: {
      name: "",
      phone: "",
      city: "",
      address: "",
      email: "",
      contactPerson: "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const selectedKind = useWatch({ control: form.control, name: "kind" });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await registerOrganisation(values);
      if (result && !result.ok) {
        setFormError(
          applyServerErrors(result, form.setError, [
            "kind",
            "name",
            "phone",
            "city",
            "address",
            "email",
            "contactPerson",
          ]),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <FormAlert message={formError} />

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">
          What best describes you?
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {KIND_OPTIONS.map((option) => {
            const checked = selectedKind === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors",
                  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  checked ? "border-primary bg-accent" : "hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  value={option.value}
                  className="sr-only"
                  aria-describedby={errors.kind ? "kind-error" : undefined}
                  {...form.register("kind")}
                />
                <option.icon
                  className={cn(
                    "mt-0.5 size-5 shrink-0",
                    checked ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
                <span className="grid gap-0.5">
                  <span className="text-sm font-medium">{option.title}</span>
                  <span className="text-sm text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        {errors.kind ? (
          <p id="kind-error" className="text-sm text-destructive">
            {errors.kind.message}
          </p>
        ) : null}
      </fieldset>

      <div className="grid gap-4">
        <TextField
          id="name"
          label="Business name"
          autoComplete="organization"
          error={errors.name?.message}
          {...form.register("name")}
        />
        <TextField
          id="phone"
          label="Business phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="0771 234 567"
          error={errors.phone?.message}
          {...form.register("phone")}
        />
        <TextField
          id="city"
          label="Town or city"
          autoComplete="address-level2"
          placeholder="Harare"
          error={errors.city?.message}
          {...form.register("city")}
        />
        <TextField
          id="address"
          label="Street address (optional)"
          autoComplete="street-address"
          error={errors.address?.message}
          {...form.register("address")}
        />
        <TextField
          id="email"
          label="Business email (optional)"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...form.register("email")}
        />
        {selectedKind === "supplier" ? (
          <TextField
            id="contactPerson"
            label="Contact person (optional)"
            autoComplete="name"
            description="Who repair businesses should ask for."
            error={errors.contactPerson?.message}
            {...form.register("contactPerson")}
          />
        ) : null}
      </div>

      <Button
        type="submit"
        disabled={isSubmitting}
        className="w-full sm:w-auto"
      >
        {isSubmitting ? "Saving…" : "Complete setup"}
      </Button>
    </form>
  );
}
