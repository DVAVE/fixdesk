"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Smartphone, Store, Wrench } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { type z } from "zod";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { registerCustomerAccount } from "@/features/my-repairs/actions";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { cn } from "@/lib/utils";

import { registerOrganisation } from "../actions";
import { registerOrganisationSchema } from "../schemas";

type AccountRole = "repair_business" | "supplier" | "customer";

const ROLE_OPTIONS = [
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
  {
    value: "customer",
    title: "Customer",
    description: "I brought a device in for repair and want to follow it.",
    icon: Smartphone,
  },
] as const satisfies readonly {
  value: AccountRole;
  title: string;
  description: string;
  icon: unknown;
}[];

/**
 * Account setup after sign-up: choose one role. Businesses and suppliers
 * enter their details; customers need nothing more. `next` is where to go
 * afterwards (e.g. back to "Save to my account" for a tracking link).
 */
export function RegisterOrganisationForm({ next }: { next?: string }) {
  const [role, setRole] = useState<AccountRole | null>(null);

  return (
    <div className="grid gap-6">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">
          What best describes you?
        </legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {ROLE_OPTIONS.map((option) => {
            const checked = role === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors sm:flex-col",
                  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  checked ? "border-primary bg-accent" : "hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={checked}
                  onChange={() => setRole(option.value)}
                  className="sr-only"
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
      </fieldset>

      {role === "customer" ? (
        <CustomerSetup next={next} />
      ) : role ? (
        // Re-mount when switching between business and supplier so each
        // starts from a clean, correctly typed form.
        <OrganisationSetup key={role} kind={role} />
      ) : null}
    </div>
  );
}

function CustomerSetup({ next }: { next?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    try {
      const result = await registerCustomerAccount(next);
      // On success the action redirects.
      if (result && !result.ok) setError(result.message);
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-4">
      <FormAlert message={error} />
      <p className="text-sm text-muted-foreground">
        A customer account lets you follow your repairs at any shop that uses
        FixDesk: live status, updates, photos and payments in one place. Save a
        repair from the tracking link the shop sends you, or it appears
        automatically when the shop records your email address.
      </p>
      <p className="text-sm text-muted-foreground">
        A customer account cannot also run a business or supplier on FixDesk.
      </p>
      <Button
        type="button"
        onClick={() => void submit()}
        disabled={pending}
        className="w-full sm:w-auto"
      >
        {pending ? "Saving…" : "Create my customer account"}
      </Button>
    </div>
  );
}

function OrganisationSetup({ kind }: { kind: "repair_business" | "supplier" }) {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<
    z.input<typeof registerOrganisationSchema>,
    unknown,
    z.output<typeof registerOrganisationSchema>
  >({
    resolver: zodResolver(registerOrganisationSchema),
    defaultValues: {
      kind,
      name: "",
      phone: "",
      city: "",
      address: "",
      email: "",
      contactPerson: "",
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await registerOrganisation(values);
      if (result && !result.ok) {
        setFormError(
          applyServerErrors(result, form.setError, [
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
      <FormAlert message={formError ?? errors.kind?.message ?? null} />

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
        {kind === "supplier" ? (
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
