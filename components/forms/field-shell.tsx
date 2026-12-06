import { type ReactNode } from "react";

import { Label } from "@/components/ui/label";

export type FieldAria = {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

type FieldShellProps = {
  id: string;
  label: string;
  description?: string;
  error?: string;
  /** Receives the id and ARIA attributes to spread onto the control. */
  children: (aria: FieldAria) => ReactNode;
};

/**
 * Label, hint and error message for any form control, linked through
 * htmlFor / aria-describedby, with aria-invalid set on error.
 */
export function FieldShell({
  id,
  label,
  description,
  error,
  children,
}: FieldShellProps) {
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ");

  return (
    // content-start: in a multi-column row, a taller neighbour (e.g. one with
    // a hint) must not stretch this field's label away from its control.
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {description ? (
        <p id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
