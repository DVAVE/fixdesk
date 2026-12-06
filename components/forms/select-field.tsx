import { type ComponentProps } from "react";

import { FieldShell } from "@/components/forms/field-shell";
import { NativeSelect } from "@/components/ui/native-select";

type SelectFieldProps = ComponentProps<typeof NativeSelect> & {
  id: string;
  label: string;
  description?: string;
  error?: string;
  options: readonly { value: string; label: string }[];
  /** Adds an empty first option, e.g. "Choose…". */
  placeholder?: string;
};

export function SelectField({
  id,
  label,
  description,
  error,
  options,
  placeholder,
  ...selectProps
}: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} description={description} error={error}>
      {(aria) => (
        <NativeSelect {...aria} {...selectProps}>
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </FieldShell>
  );
}
