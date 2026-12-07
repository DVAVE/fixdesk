"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { type z } from "zod";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";

import { signIn } from "../actions";
import { loginSchema } from "../schemas";

const LINK_ERROR_MESSAGES: Record<string, string> = {
  confirmation_failed:
    "That confirmation link is invalid or has expired. Try logging in, or sign up again to get a new link.",
};

const NETWORK_ERROR_MESSAGE =
  "Could not reach the server. Check your connection and try again.";

export function LoginForm() {
  const searchParams = useSearchParams();
  const linkError = searchParams.get("error");
  const next = searchParams.get("next");
  const signUpHref = next
    ? `/signup?next=${encodeURIComponent(next)}`
    : "/signup";
  const [formError, setFormError] = useState<string | null>(
    linkError ? (LINK_ERROR_MESSAGES[linkError] ?? null) : null,
  );

  const form = useForm<
    z.input<typeof loginSchema>,
    unknown,
    z.output<typeof loginSchema>
  >({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      next: next ?? undefined,
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await signIn(values);
      if (result && !result.ok) {
        setFormError(
          applyServerErrors(result, form.setError, ["email", "password"]),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <TextField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        error={errors.email?.message}
        {...form.register("email")}
      />
      <TextField
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Logging in…" : "Log in"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New to FixDesk?{" "}
        <Link
          href={signUpHref}
          className="font-medium text-primary hover:underline"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
