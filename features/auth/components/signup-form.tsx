"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { type z } from "zod";

import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";

import { signUp } from "../actions";
import { signUpSchema } from "../schemas";

const NETWORK_ERROR_MESSAGE =
  "Could not reach the server. Check your connection and try again.";

export function SignUpForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? undefined;
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  const [formError, setFormError] = useState<string | null>(null);
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);

  const form = useForm<
    z.input<typeof signUpSchema>,
    unknown,
    z.output<typeof signUpSchema>
  >({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "", next },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await signUp(values);
      if (!result) return; // redirected (email confirmation disabled)
      if (result.ok) {
        setSentToEmail(result.data.email);
      } else {
        setFormError(
          applyServerErrors(result, form.setError, [
            "fullName",
            "email",
            "password",
          ]),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  if (sentToEmail) {
    return (
      <div className="grid gap-3 text-center" role="status">
        <MailCheck
          className="mx-auto size-10 text-primary"
          aria-hidden="true"
        />
        <h2 className="text-lg font-semibold">Check your email</h2>
        <p className="text-sm text-muted-foreground">
          If <span className="font-medium text-foreground">{sentToEmail}</span>{" "}
          can be registered, we have sent a confirmation link to it. Open the
          link to activate your account, then finish setting it up.
        </p>
        <p className="text-sm text-muted-foreground">
          Already confirmed?{" "}
          <Link
            href={loginHref}
            className="font-medium text-primary hover:underline"
          >
            Log in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormAlert message={formError} />
      <TextField
        id="fullName"
        label="Full name"
        autoComplete="name"
        error={errors.fullName?.message}
        {...form.register("fullName")}
      />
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
        autoComplete="new-password"
        description="At least 8 characters, including a letter and a number."
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href={loginHref}
          className="font-medium text-primary hover:underline"
        >
          Log in
        </Link>
      </p>
    </form>
  );
}
