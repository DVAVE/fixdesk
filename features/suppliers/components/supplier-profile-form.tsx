"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MAX_SUPPLIER_CATEGORIES } from "@/features/parts/constants";
import type { PartsCategory } from "@/features/parts/queries";
import {
  SUPPLIER_PROFILE_FIELDS,
  supplierProfileSchema,
  type SupplierProfileInput,
  type SupplierProfileValues,
} from "@/features/parts/schemas";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { cn } from "@/lib/utils";

import { updateSupplierProfile } from "../actions";

type SupplierProfileFormProps = {
  categories: PartsCategory[];
  defaultValues: SupplierProfileInput;
  /** Only the account owner may change the profile (enforced by RLS). */
  canEdit: boolean;
};

export function SupplierProfileForm({
  categories,
  defaultValues,
  canEdit,
}: SupplierProfileFormProps) {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<SupplierProfileInput, unknown, SupplierProfileValues>({
    resolver: zodResolver(supplierProfileSchema),
    defaultValues,
  });
  const { errors, isSubmitting } = form.formState;
  const categoryIds =
    useWatch({ control: form.control, name: "categoryIds" }) ?? [];
  const selected = new Set(categoryIds);

  function toggleCategory(id: string, checked: boolean) {
    form.setValue(
      "categoryIds",
      checked ? [...categoryIds, id] : categoryIds.filter((c) => c !== id),
      { shouldDirty: true, shouldValidate: form.formState.isSubmitted },
    );
  }

  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const values = form.getValues();
      const result = await updateSupplierProfile(values);
      if (result.ok) {
        toast.success("Supplier profile saved.");
        form.reset(values);
      } else {
        setFormError(
          applyServerErrors(result, form.setError, SUPPLIER_PROFILE_FIELDS),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <FormAlert message={formError} />
      <fieldset disabled={!canEdit} className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Parts you supply</CardTitle>
            <CardDescription>
              Repair businesses can only send you requests in these categories.
              Choose every category you can quote for.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <fieldset
              className="grid gap-2"
              aria-describedby={
                errors.categoryIds ? "categoryIds-error" : undefined
              }
            >
              <legend className="mb-2 text-sm font-medium">
                Categories{" "}
                <span className="font-normal text-muted-foreground">
                  ({selected.size} chosen, up to {MAX_SUPPLIER_CATEGORIES})
                </span>
              </legend>
              <ul className="grid gap-2 sm:grid-cols-2">
                {categories.map((category) => {
                  const checked = selected.has(category.id);
                  return (
                    <li key={category.id}>
                      <label
                        className={cn(
                          "flex h-full cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                          checked
                            ? "border-primary bg-accent"
                            : "hover:bg-muted",
                        )}
                      >
                        <input
                          type="checkbox"
                          name="categoryIds"
                          value={category.id}
                          checked={checked}
                          onChange={(event) =>
                            toggleCategory(category.id, event.target.checked)
                          }
                          className="mt-0.5 size-4 accent-primary"
                        />
                        <span className="grid gap-0.5">
                          <span className="text-sm font-medium">
                            {category.name}
                          </span>
                          {category.description ? (
                            <span className="text-xs text-muted-foreground">
                              {category.description}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {errors.categoryIds?.message ? (
                <p id="categoryIds-error" className="text-sm text-destructive">
                  {errors.categoryIds.message}
                </p>
              ) : null}
            </fieldset>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Business details and location</CardTitle>
            <CardDescription>
              Repair businesses you receive requests from can see these contact
              details.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <TextField
              id="name"
              label="Business name"
              autoComplete="organization"
              error={errors.name?.message}
              {...form.register("name")}
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                id="phone"
                label="Phone number"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                error={errors.phone?.message}
                {...form.register("phone")}
              />
              <TextField
                id="email"
                label="Email (optional)"
                type="email"
                inputMode="email"
                autoComplete="email"
                error={errors.email?.message}
                {...form.register("email")}
              />
            </div>
            <TextField
              id="contactPerson"
              label="Contact person (optional)"
              autoComplete="name"
              error={errors.contactPerson?.message}
              {...form.register("contactPerson")}
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                id="city"
                label="Town or city"
                autoComplete="address-level2"
                description="Businesses in the same town see you first."
                error={errors.city?.message}
                {...form.register("city")}
              />
              <TextField
                id="address"
                label="Address (optional)"
                autoComplete="street-address"
                error={errors.address?.message}
                {...form.register("address")}
              />
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                {...form.register("deliversNationwide")}
              />
              <span className="grid gap-0.5">
                <span className="text-sm font-medium">
                  I deliver to other towns
                </span>
                <span className="text-xs text-muted-foreground">
                  Shown to repair businesses outside your town.
                </span>
              </span>
            </label>
          </CardContent>
        </Card>
      </fieldset>

      {canEdit ? (
        <Button
          type="submit"
          disabled={isSubmitting}
          className="sm:justify-self-start"
        >
          {isSubmitting ? "Saving…" : "Save profile"}
        </Button>
      ) : null}
    </form>
  );
}
