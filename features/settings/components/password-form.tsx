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

import { changePassword } from "../actions";
import {
  PASSWORD_FIELDS,
  passwordChangeSchema,
  type PasswordChangeInput,
} from "../schemas";

const EMPTY: PasswordChangeInput = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

export function PasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PasswordChangeInput>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: EMPTY,
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await changePassword(values);
      if (result.ok) {
        toast.success(
          "Password changed. Any other phones or computers were logged out.",
        );
        form.reset(EMPTY);
      } else {
        setFormError(applyServerErrors(result, form.setError, PASSWORD_FIELDS));
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormAlert message={formError} />
      <TextField
        id="currentPassword"
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...form.register("currentPassword")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="newPassword"
          label="New password"
          type="password"
          autoComplete="new-password"
          description="At least 8 characters, with letters and numbers."
          error={errors.newPassword?.message}
          {...form.register("newPassword")}
        />
        <TextField
          id="confirmPassword"
          label="New password again"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...form.register("confirmPassword")}
        />
      </div>
      <Button
        type="submit"
        disabled={isSubmitting}
        className="sm:justify-self-start"
      >
        {isSubmitting ? "Changing…" : "Change password"}
      </Button>
    </form>
  );
}
