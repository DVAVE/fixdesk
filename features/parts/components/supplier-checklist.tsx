"use client";

import { MapPin, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { MAX_RECIPIENTS } from "../constants";
import type { EligibleSupplier } from "../queries";

type SupplierChecklistProps = {
  id: string;
  legend: string;
  suppliers: EligibleSupplier[];
  selected: readonly string[];
  onChange: (supplierIds: string[]) => void;
  error?: string;
  disabled?: boolean;
};

/**
 * Checkbox list of suppliers that stock the chosen category. Suppliers in
 * the business's own town are listed first.
 */
export function SupplierChecklist({
  id,
  legend,
  suppliers,
  selected,
  onChange,
  error,
  disabled,
}: SupplierChecklistProps) {
  const errorId = error ? `${id}-error` : undefined;
  const allIds = suppliers.map((s) => s.supplierId).slice(0, MAX_RECIPIENTS);
  const selectedSet = new Set(selected);

  function toggle(supplierId: string, checked: boolean) {
    onChange(
      checked
        ? [...selected, supplierId]
        : selected.filter((value) => value !== supplierId),
    );
  }

  return (
    <fieldset
      className="grid gap-3"
      aria-describedby={errorId}
      aria-invalid={error ? true : undefined}
      disabled={disabled}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-medium">
          {legend}{" "}
          <span className="font-normal text-muted-foreground">
            ({selected.length} of {suppliers.length} chosen)
          </span>
        </legend>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(allIds)}
          >
            Choose all
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([])}
          >
            Clear
          </Button>
        </div>
      </div>

      <ul className="grid gap-2 sm:grid-cols-2">
        {suppliers.map((supplier) => {
          const checked = selectedSet.has(supplier.supplierId);
          return (
            <li key={supplier.supplierId}>
              <label
                className={cn(
                  "flex h-full cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                  checked ? "border-primary bg-accent" : "hover:bg-muted",
                )}
              >
                <input
                  type="checkbox"
                  name={id}
                  value={supplier.supplierId}
                  checked={checked}
                  onChange={(event) =>
                    toggle(supplier.supplierId, event.target.checked)
                  }
                  className="mt-0.5 size-4 accent-primary"
                />
                <span className="grid min-w-0 gap-1">
                  <span className="text-sm font-medium">{supplier.name}</span>
                  <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" aria-hidden="true" />
                      {supplier.city}
                      {supplier.sameCity ? " (your town)" : ""}
                    </span>
                    {supplier.deliversNationwide ? (
                      <span className="inline-flex items-center gap-1">
                        <Truck className="size-3.5" aria-hidden="true" />
                        Delivers nationwide
                      </span>
                    ) : null}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
