"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserRound, X } from "lucide-react";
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
import type { PickerDevice } from "@/features/customers/queries";
import {
  DEVICE_TYPE_LABELS,
  deviceDisplayName,
} from "@/features/devices/constants";
import { DEVICE_TYPE_OPTIONS } from "@/features/devices/components/device-form";
import { formatPhone } from "@/lib/format";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";
import { CURRENCY_CODES, CURRENCY_LABELS } from "@/lib/money";
import { cn } from "@/lib/utils";

import { createRepairIntake, listIntakeDevices } from "../actions";
import {
  REPAIR_INTAKE_FIELDS,
  repairIntakeSchema,
  type RepairIntakeInput,
  type RepairIntakeValues,
} from "../schemas";
import { CustomerPicker, type PickedCustomer } from "./customer-picker";
import { IntakeCustomerHistory } from "./intake-customer-history";

const CURRENCY_OPTIONS = CURRENCY_CODES.map((value) => ({
  value,
  label: CURRENCY_LABELS[value],
}));

type DevicesState =
  | { status: "idle" | "loading" }
  | { status: "ready"; devices: PickerDevice[] }
  | { status: "error"; message: string };

type RepairIntakeFormProps = {
  initialCustomer?: PickedCustomer;
  initialDevices?: PickerDevice[];
  initialDeviceId?: string;
};

/**
 * Repair intake, designed for a phone: one column, large touch targets,
 * native pickers. Customer → device → fault, submitted as one transaction.
 */
export function RepairIntakeForm({
  initialCustomer,
  initialDevices,
  initialDeviceId,
}: RepairIntakeFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [customer, setCustomer] = useState<PickedCustomer | null>(
    initialCustomer ?? null,
  );
  const [customerMode, setCustomerMode] = useState<"search" | "new">("search");
  const [devicesState, setDevicesState] = useState<DevicesState>(
    initialDevices
      ? { status: "ready", devices: initialDevices }
      : { status: "idle" },
  );
  // A fresh key per form keeps double submits to a single repair.
  const [intakeKey] = useState(() => crypto.randomUUID());

  const form = useForm<RepairIntakeInput, unknown, RepairIntakeValues>({
    resolver: zodResolver(repairIntakeSchema),
    defaultValues: {
      intakeKey,
      customerId: initialCustomer?.id ?? "",
      customerFullName: "",
      customerPhone: "",
      customerEmail: "",
      deviceId: initialDeviceId ?? "",
      deviceType: "",
      deviceBrand: "",
      deviceModel: "",
      deviceSerialNumber: "",
      deviceColour: "",
      reportedFault: "",
      intakeCondition: "",
      estimateAmount: "",
      currency: "USD",
      promisedAt: "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const deviceId = useWatch({ control: form.control, name: "deviceId" });

  async function pickCustomer(picked: PickedCustomer) {
    setCustomer(picked);
    form.setValue("customerId", picked.id);
    form.setValue("deviceId", "");
    setDevicesState({ status: "loading" });
    try {
      const result = await listIntakeDevices(picked.id);
      setDevicesState(
        result.ok
          ? { status: "ready", devices: result.data }
          : { status: "error", message: result.message },
      );
    } catch {
      setDevicesState({ status: "error", message: NETWORK_ERROR_MESSAGE });
    }
  }

  function clearCustomer() {
    setCustomer(null);
    form.setValue("customerId", "");
    form.setValue("deviceId", "");
    setDevicesState({ status: "idle" });
  }

  // handleSubmit validates in the browser first. The server receives the raw
  // form fields (not the transformed output, which has a different shape)
  // and validates them again with the same schema.
  const onSubmit = form.handleSubmit(async () => {
    setFormError(null);
    try {
      const result = await createRepairIntake(form.getValues());
      if (result && !result.ok) {
        setFormError(
          applyServerErrors(result, form.setError, REPAIR_INTAKE_FIELDS),
        );
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  const existingDevices =
    customer && devicesState.status === "ready" ? devicesState.devices : [];
  const showNewDeviceFields = !deviceId;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <FormAlert message={formError} />

      {/* 1. Customer */}
      <Card>
        <CardHeader>
          <CardTitle>1. Customer</CardTitle>
          <CardDescription>
            Find a returning customer or add a new one.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {customer ? (
            <div className="flex items-center gap-3 rounded-lg border bg-accent px-3 py-3">
              <UserRound
                className="size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="grid flex-1 gap-0.5">
                <span className="text-sm font-medium">
                  {customer.full_name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatPhone(customer.phone)}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearCustomer}
              >
                <X aria-hidden="true" />
                Change
              </Button>
            </div>
          ) : null}
          {customer ? (
            <IntakeCustomerHistory key={customer.id} customerId={customer.id} />
          ) : (
            <>
              <div
                role="radiogroup"
                aria-label="Customer"
                className="grid grid-cols-2 gap-2"
              >
                {(
                  [
                    ["search", "Returning customer"],
                    ["new", "New customer"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={customerMode === mode}
                    onClick={() => setCustomerMode(mode)}
                    className={cn(
                      "h-10 rounded-lg border text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      customerMode === mode
                        ? "border-primary bg-accent text-accent-foreground"
                        : "bg-card hover:bg-muted",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {customerMode === "search" ? (
                <>
                  <CustomerPicker onPick={pickCustomer} />
                  {/* With no customer chosen, validation falls back to the
                      (hidden) new-customer fields; explain what to do. */}
                  {errors.customerId ||
                  errors.customerFullName ||
                  errors.customerPhone ? (
                    <p className="text-sm text-destructive" role="alert">
                      {errors.customerId?.message ??
                        "Find and choose the customer, or switch to New customer."}
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="grid gap-4">
                  <TextField
                    id="customerFullName"
                    label="Full name"
                    autoComplete="off"
                    error={errors.customerFullName?.message}
                    {...form.register("customerFullName")}
                  />
                  <TextField
                    id="customerPhone"
                    label="Phone number"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    placeholder="0771 234 567"
                    error={errors.customerPhone?.message}
                    {...form.register("customerPhone")}
                  />
                  <TextField
                    id="customerEmail"
                    label="Email (optional)"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    error={errors.customerEmail?.message}
                    {...form.register("customerEmail")}
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* 2. Device */}
      <Card>
        <CardHeader>
          <CardTitle>2. Device</CardTitle>
          <CardDescription>
            Never record PINs, passcodes or account passwords.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {customer && devicesState.status === "loading" ? (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Loading this customer&apos;s devices…
            </p>
          ) : null}
          {customer && devicesState.status === "error" ? (
            <p className="text-sm text-destructive" role="alert">
              {devicesState.message}
            </p>
          ) : null}

          {existingDevices.length > 0 ? (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">
                Which device is it?
              </legend>
              {existingDevices.map((device) => (
                <label
                  key={device.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                    deviceId === device.id
                      ? "border-primary bg-accent"
                      : "hover:bg-muted",
                  )}
                >
                  <input
                    type="radio"
                    value={device.id}
                    className="size-4 accent-primary"
                    {...form.register("deviceId")}
                  />
                  <span className="grid gap-0.5">
                    <span className="text-sm font-medium">
                      {deviceDisplayName(device)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {DEVICE_TYPE_LABELS[device.device_type]}
                      {device.colour ? ` · ${device.colour}` : ""}
                      {device.serial_number ? ` · ${device.serial_number}` : ""}
                    </span>
                  </span>
                </label>
              ))}
              <label
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                  !deviceId ? "border-primary bg-accent" : "hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  value=""
                  className="size-4 accent-primary"
                  {...form.register("deviceId")}
                />
                <span className="text-sm font-medium">A different device</span>
              </label>
              {errors.deviceId ? (
                <p className="text-sm text-destructive">
                  {errors.deviceId.message}
                </p>
              ) : null}
            </fieldset>
          ) : null}

          {showNewDeviceFields ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <SelectField
                  id="deviceType"
                  label="Device type"
                  placeholder="Choose…"
                  options={DEVICE_TYPE_OPTIONS}
                  error={errors.deviceType?.message}
                  {...form.register("deviceType")}
                />
              </div>
              <TextField
                id="deviceBrand"
                label="Brand"
                placeholder="Samsung"
                autoComplete="off"
                error={errors.deviceBrand?.message}
                {...form.register("deviceBrand")}
              />
              <TextField
                id="deviceModel"
                label="Model"
                placeholder="Galaxy A54"
                autoComplete="off"
                error={errors.deviceModel?.message}
                {...form.register("deviceModel")}
              />
              <TextField
                id="deviceSerialNumber"
                label="IMEI or serial (optional)"
                autoComplete="off"
                error={errors.deviceSerialNumber?.message}
                {...form.register("deviceSerialNumber")}
              />
              <TextField
                id="deviceColour"
                label="Colour (optional)"
                autoComplete="off"
                error={errors.deviceColour?.message}
                {...form.register("deviceColour")}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* 3. Fault */}
      <Card>
        <CardHeader>
          <CardTitle>3. Fault and intake</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <TextareaField
            id="reportedFault"
            label="Fault reported by the customer"
            rows={3}
            placeholder="Screen cracked after a fall; touch not working at the bottom."
            error={errors.reportedFault?.message}
            {...form.register("reportedFault")}
          />
          <TextareaField
            id="intakeCondition"
            label="Condition and accessories received (optional)"
            rows={2}
            placeholder="Scratched back, no SIM tray. Charger and case included."
            error={errors.intakeCondition?.message}
            {...form.register("intakeCondition")}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              id="estimateAmount"
              label="Estimate (optional)"
              inputMode="decimal"
              placeholder="0.00"
              autoComplete="off"
              error={errors.estimateAmount?.message}
              {...form.register("estimateAmount")}
            />
            <SelectField
              id="currency"
              label="Currency"
              options={CURRENCY_OPTIONS}
              error={errors.currency?.message}
              {...form.register("currency")}
            />
            <TextField
              id="promisedAt"
              label="Promised by (optional)"
              type="date"
              error={errors.promisedAt?.message}
              {...form.register("promisedAt")}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link href="/repairs">Cancel</Link>
        </Button>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? "Creating repair…" : "Create repair"}
        </Button>
      </div>
    </form>
  );
}
