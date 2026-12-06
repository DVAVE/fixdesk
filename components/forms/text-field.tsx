import { type ComponentProps } from "react";

import { FieldShell } from "@/components/forms/field-shell";
import { Input } from "@/components/ui/input";

type TextFieldProps = ComponentProps<typeof Input> & {
  id: string;
  label: string;
  description?: string;
  error?: string;
};

/**
 * Accessible labelled input: the label, hint and error message are linked
 * to the input via htmlFor / aria-describedby, and aria-invalid is set when
 * there is an error.
 */
export function TextField({
  id,
  label,
  description,
  error,
  ...inputProps
}: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} description={description} error={error}>
      {(aria) => <Input {...aria} {...inputProps} />}
    </FieldShell>
  );
}
