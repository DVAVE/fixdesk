import {
  type FieldValues,
  type Path,
  type UseFormSetError,
} from "react-hook-form";

import { type ActionResult } from "@/lib/action-result";

/**
 * Copies field errors returned by a Server Function onto a React Hook Form
 * instance, so server-side validation messages appear next to the fields.
 * Returns the form-level message to display (if any).
 */
export function applyServerErrors<TValues extends FieldValues>(
  result: Extract<ActionResult<unknown>, { ok: false }>,
  setError: UseFormSetError<TValues>,
  knownFields: readonly Path<TValues>[],
): string {
  for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
    const message = messages?.[0];
    if (message && (knownFields as readonly string[]).includes(field)) {
      setError(field as Path<TValues>, { type: "server", message });
    }
  }
  return result.message;
}
