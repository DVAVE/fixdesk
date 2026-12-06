import { type z } from "zod";

/**
 * Standard return type for Server Functions called from forms.
 * Messages are always safe to show to users: never raw database errors.
 */
export type ActionResult<TData = undefined> =
  | { ok: true; data: TData }
  | {
      ok: false;
      message: string;
      fieldErrors?: Partial<Record<string, string[]>>;
    };

export function validationFailure(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Partial<Record<string, string[]>> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return {
    ok: false,
    message: "Please correct the highlighted fields.",
    fieldErrors,
  };
}

export const UNEXPECTED_ERROR_MESSAGE =
  "Something went wrong. Please try again in a moment.";
