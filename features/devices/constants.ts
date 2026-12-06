import { Constants, type Enums } from "@/types/database";

export type DeviceType = Enums<"device_type">;

export const DEVICE_TYPES = Constants.public.Enums.device_type;

export const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  phone: "Phone",
  tablet: "Tablet",
  laptop: "Laptop",
  desktop: "Desktop computer",
  smartwatch: "Smartwatch",
  other: "Other",
};

export function deviceDisplayName(device: {
  brand: string | null;
  model: string | null;
}): string {
  return [device.brand, device.model].filter(Boolean).join(" ") || "Device";
}
