import { z } from "zod";

import { optionalText, requiredText } from "@/lib/validation/fields";

import { DEVICE_TYPES } from "./constants";

/**
 * Device details. Limits match public.devices in the database.
 * FixDesk never asks for device PINs, passcodes or account passwords.
 */
export const deviceFieldsSchema = z.object({
  deviceType: z.enum(DEVICE_TYPES, { error: "Choose the device type." }),
  brand: requiredText("Enter the brand", { max: 60 }),
  model: requiredText("Enter the model", { max: 80 }),
  serialNumber: optionalText(60),
  colour: optionalText(40),
});

export const deviceSchema = deviceFieldsSchema.extend({
  notes: optionalText(500),
});

export type DeviceInput = z.input<typeof deviceSchema>;
export type DeviceValues = z.output<typeof deviceSchema>;

export const DEVICE_FIELDS = [
  "deviceType",
  "brand",
  "model",
  "serialNumber",
  "colour",
  "notes",
] as const;
