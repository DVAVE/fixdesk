"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PackageSearch } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { createPartsRequest, listEligibleSuppliers } from "../actions";
import {
  MAX_QUANTITY,
  MAX_RECIPIENTS,
  PART_CONDITION_LABELS,
  PART_CONDITIONS,
} from "../constants";
import type { EligibleSupplier, PartsCategory } from "../queries";
import {
  PARTS_REQUEST_FIELDS,
  partsRequestSchema,
  type PartsRequestInput,
  type PartsRequestValues,
} from "../schemas";
import { SupplierChecklist } from "./supplier-checklist";

export type RepairOption = {
  id: string;
  label: string;
  brand: string | null;
  model: string | null;
};

type SuppliersState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; suppliers: EligibleSupplier[] }
  | { status: "error"; message: string };

const CONDITION_OPTIONS = PART_CONDITIONS.map((value) => ({
  value,
  label: PART_CONDITION_LABELS[value],
}));

type PartsRequestFormProps = {
  categories: PartsCategory[];
  repairs: RepairOption[];
  initialRepairId?: string;
  cancelHref: string;
};

/**
 * New parts request: what is needed, for which device, and which suppliers
 * receive it. Only suppliers that stock the chosen category are offered.
 */
export function PartsRequestForm({
  categories,
  repairs,
  initialRepairId,
  cancelHref,
}: PartsRequestFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [suppliersState, setSuppliersState] = useState<SuppliersState>({
    status: "idle",
  });
  // A fresh key per form keeps double submits to a single request.
  const [requestKey] = useState(() => crypto.randomUUID());
  const initialRepair = repairs.find((r) => r.id === initialRepairId);

  const form = useForm<PartsRequestInput, unknown, PartsRequestValues>({
    resolver: zodResolver(partsRequestSchema),
    defaultValues: {
      requestKey,
      repairJobId: initialRepair?.id ?? "",
      categoryId: "",
      partName: "",
      deviceMake: initialRepair?.brand ?? "",
      deviceModel: initialRepair?.model ?? "",
      description: "",
      quantity: "1",
      preferredCondition: "",
      neededBy: "",
      supplierIds: [],
    },
  });
  const { errors, isSubmitting } = form.formState;
  const supplierIds = useWatch({ control: form.control, name: "supplierIds" });

  async function loadSuppliers(categoryId: string) {
    form.setValue("supplierIds", []);
    if (!categoryId) {
      setSuppliersState({ status: "idle" });
      return;
    }
    setSuppliersState({ status: "loading" });
    try {
      const result = await listEligibleSuppliers(categoryId);
      if (!result.ok) {
        setSuppliersState({ status: "error", message: result.message });
        return;
      }
      setSuppliersState({ status: "ready", suppliers: result.data });
      // Everyone is chosen by default; untick any you do not want. After a
      // submit attempt, re-validate so an earlier "choose a supplier" error
      // clears as soon as suppliers are chosen.
      form.setValue(
        "supplierIds",
        result.data.slice(0, MAX_RECIPIENTS).map((s) => s.supplierId),
        { shouldValidate: form.formState.isSubmitted },
      );
    } catch {
      setSuppliersState({ status: "error", message: NETWORK_ERROR_MESSAGE });
    }
  }

  function onRepairChange(repairId: string) {
    const repair = repairs.find((r) => r.id === repairId);
    if (!repair) return;
    // Prefill the device only where nothing has been typed yet.
    if (!form.getValues("deviceMake"))
      form.setValue("deviceMake", repair.brand ?? "");
    if (!form.getValues("deviceModel"))
      form.setValue("deviceModel", repair.model ?? "");
  }

  // The server receives the raw form fields and validates them again.
  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const result = await createPartsRequest(form.getValues());
      if (result && !result.ok) {
        setFormError(
          applyServerErrors(result, form.setError, PARTS_REQUEST_FIELDS),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  const categoryField = form.register("categoryId", {
    onChange: (event: React.ChangeEvent<HTMLSelectElement>) =>
      void loadSuppliers(event.target.value),
  });
  const repairField = form.register("repairJobId", {
    onChange: (event: React.ChangeEvent<HTMLSelectElement>) =>
      onRepairChange(event.target.value),
  });

  const noSuppliers =
    suppliersState.status === "ready" && suppliersState.suppliers.length === 0;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <FormAlert message={formError} />

      <Card>
        <CardHeader>
          <CardTitle>What do you need?</CardTitle>
          <CardDescription>
            Suppliers see these details and the device model. They never see
            your customer&apos;s details.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <SelectField
            id="categoryId"
            label="Parts category"
            placeholder="Choose a category…"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            error={errors.categoryId?.message}
            {...categoryField}
          />
          <TextField
            id="partName"
            label="Part"
            placeholder="e.g. Screen assembly with frame"
            autoComplete="off"
            maxLength={120}
            error={errors.partName?.message}
            {...form.register("partName")}
          />
          <div className="grid gap-5 sm:grid-cols-3">
            <TextField
              id="quantity"
              label="Quantity"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_QUANTITY}
              error={errors.quantity?.message}
              {...form.register("quantity")}
            />
            <SelectField
              id="preferredCondition"
              label="Condition"
              placeholder="Any condition"
              options={CONDITION_OPTIONS}
              error={errors.preferredCondition?.message}
              {...form.register("preferredCondition")}
            />
            <TextField
              id="neededBy"
              label="Needed by (optional)"
              type="date"
              error={errors.neededBy?.message}
              {...form.register("neededBy")}
            />
          </div>
          <TextareaField
            id="description"
            label="Details for suppliers (optional)"
            rows={3}
            maxLength={1000}
            description="Colour, part number, variant or anything that helps suppliers quote the right part."
            error={errors.description?.message}
            {...form.register("description")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Device</CardTitle>
          <CardDescription>
            Link the repair that needs this part to see the request on the
            repair page.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <SelectField
            id="repairJobId"
            label="Repair (optional)"
            placeholder="Not linked to a repair"
            options={repairs.map((r) => ({ value: r.id, label: r.label }))}
            error={errors.repairJobId?.message}
            {...repairField}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              id="deviceMake"
              label="Make (optional)"
              placeholder="e.g. Samsung"
              autoComplete="off"
              maxLength={60}
              error={errors.deviceMake?.message}
              {...form.register("deviceMake")}
            />
            <TextField
              id="deviceModel"
              label="Model (optional)"
              placeholder="e.g. Galaxy A54"
              autoComplete="off"
              maxLength={80}
              error={errors.deviceModel?.message}
              {...form.register("deviceModel")}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Send to suppliers</CardTitle>
          <CardDescription>
            Only suppliers that list the chosen category are shown. Each one
            sees the request and can send you a quotation; they cannot see each
            other&apos;s prices.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {suppliersState.status === "idle" ? (
            <p className="text-sm text-muted-foreground">
              Choose a parts category to see suppliers.
            </p>
          ) : suppliersState.status === "loading" ? (
            <p className="text-sm text-muted-foreground" role="status">
              Loading suppliers…
            </p>
          ) : suppliersState.status === "error" ? (
            <FormAlert message={suppliersState.message} />
          ) : noSuppliers ? (
            <div className="flex items-start gap-3 rounded-lg border border-dashed p-4 text-sm">
              <PackageSearch
                className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="text-muted-foreground">
                No suppliers list this category yet, so the request cannot be
                sent. Suppliers choose their categories in their supplier
                profile. Try another category, such as &ldquo;Other
                parts&rdquo;.
              </p>
            </div>
          ) : (
            <SupplierChecklist
              id="supplierIds"
              legend="Suppliers"
              suppliers={suppliersState.suppliers}
              selected={supplierIds ?? []}
              onChange={(ids) =>
                form.setValue("supplierIds", ids, {
                  shouldValidate: form.formState.isSubmitted,
                })
              }
              error={errors.supplierIds?.message}
            />
          )}
          {suppliersState.status !== "ready" && errors.supplierIds?.message ? (
            <p className="mt-2 text-sm text-destructive">
              {errors.supplierIds.message}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-2">
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button asChild variant="outline">
            <Link href={cancelHref}>Cancel</Link>
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting || noSuppliers}
            aria-describedby={noSuppliers ? "send-blocked-reason" : undefined}
          >
            {isSubmitting ? "Sending…" : "Send request"}
          </Button>
        </div>
        {/* Say why the button is disabled right next to it. */}
        {noSuppliers ? (
          <p
            id="send-blocked-reason"
            className="text-sm text-muted-foreground sm:text-right"
          >
            Can&apos;t send yet: no supplier stocks the chosen category.
          </p>
        ) : null}
      </div>
    </form>
  );
}
