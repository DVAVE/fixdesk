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

import { updateProfile } from "../actions";
import {
  PROFILE_FIELDS,
  profileSchema,
  type ProfileInput,
  type ProfileValues,
} from "../schemas";

export function ProfileForm({
  defaultValues,
}: {
  defaultValues: ProfileInput;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProfileInput, unknown, ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues,
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const values = form.getValues();
      const result = await updateProfile(values);
      if (result.ok) {
        toast.success("Your details were saved.");
        form.reset(values);
      } else {
        setFormError(applyServerErrors(result, form.setError, PROFILE_FIELDS));
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormAlert message={formError} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="fullName"
          label="Full name"
          autoComplete="name"
          description="Shown to your team and on updates you write."
          error={errors.fullName?.message}
          {...form.register("fullName")}
        />
        <TextField
          id="profilePhone"
          label="Phone number (optional)"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          error={errors.phone?.message}
          {...form.register("phone")}
        />
      </div>
      <Button
        type="submit"
        disabled={isSubmitting || !isDirty}
        className="sm:justify-self-start"
      >
        {isSubmitting ? "Saving…" : "Save my details"}
      </Button>
    </form>
  );
}
