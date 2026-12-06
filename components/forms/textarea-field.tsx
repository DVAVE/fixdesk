import { type ComponentProps } from "react";

import { FieldShell } from "@/components/forms/field-shell";
import { Textarea } from "@/components/ui/textarea";

type TextareaFieldProps = ComponentProps<typeof Textarea> & {
  id: string;
  label: string;
  description?: string;
  error?: string;
};

export function TextareaField({
  id,
  label,
  description,
  error,
  ...textareaProps
}: TextareaFieldProps) {
  return (
    <FieldShell id={id} label={label} description={description} error={error}>
      {(aria) => <Textarea {...aria} {...textareaProps} />}
    </FieldShell>
  );
}
