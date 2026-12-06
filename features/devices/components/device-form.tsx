"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/forms/apply-server-errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/forms/network-error";

import { createDevice, updateDevice } from "../actions";
import { DEVICE_TYPE_LABELS, DEVICE_TYPES } from "../constants";
import {
  DEVICE_FIELDS,
  deviceSchema,
  type DeviceInput,
  type DeviceValues,
} from "../schemas";

export const DEVICE_TYPE_OPTIONS = DEVICE_TYPES.map((value) => ({
  value,
  label: DEVICE_TYPE_LABELS[value],
}));

type DeviceFormProps =
  | { mode: "create"; customerId: string; cancelHref: string }
  | {
      mode: "edit";
      deviceId: string;
      defaultValues: DeviceInput;
      cancelHref: string;
    };

export function DeviceForm(props: DeviceFormProps) {
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<DeviceInput, unknown, DeviceValues>({
    resolver: zodResolver(deviceSchema),
    defaultValues:
      props.mode === "edit"
        ? props.defaultValues
        : {
            brand: "",
            model: "",
            serialNumber: "",
            colour: "",
            notes: "",
          },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result =
        props.mode === "edit"
          ? await updateDevice(props.deviceId, values)
          : await createDevice(props.customerId, values);
      if (result && !result.ok) {
        setFormError(applyServerErrors(result, form.setError, DEVICE_FIELDS));
      }
    } catch {
      setFormError(NETWORK_ERROR_MESSAGE);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormAlert message={formError} />
      <SelectField
        id="deviceType"
        label="Device type"
        placeholder="Choose…"
        options={DEVICE_TYPE_OPTIONS}
        error={errors.deviceType?.message}
        {...form.register("deviceType")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="brand"
          label="Brand"
          placeholder="Samsung"
          autoComplete="off"
          error={errors.brand?.message}
          {...form.register("brand")}
        />
        <TextField
          id="model"
          label="Model"
          placeholder="Galaxy A54"
          autoComplete="off"
          error={errors.model?.message}
          {...form.register("model")}
        />
        <TextField
          id="serialNumber"
          label="IMEI or serial number (optional)"
          autoComplete="off"
          error={errors.serialNumber?.message}
          {...form.register("serialNumber")}
        />
        <TextField
          id="colour"
          label="Colour (optional)"
          autoComplete="off"
          error={errors.colour?.message}
          {...form.register("colour")}
        />
      </div>
      <TextareaField
        id="notes"
        label="Notes (optional)"
        rows={3}
        description="Never record PINs, passcodes or account passwords."
        error={errors.notes?.message}
        {...form.register("notes")}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button asChild variant="outline">
          <Link href={props.cancelHref}>Cancel</Link>
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Saving…"
            : props.mode === "edit"
              ? "Save changes"
              : "Add device"}
        </Button>
      </div>
    </form>
  );
}
