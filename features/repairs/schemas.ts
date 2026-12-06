import { z } from "zod";

import { customerFieldsSchema } from "@/features/customers/schemas";
import { deviceFieldsSchema } from "@/features/devices/schemas";
import { currencySchema, optionalMoneySchema } from "@/lib/money";
import {
  optionalDateSchema,
  optionalText,
  requiredText,
  uuidSchema,
} from "@/lib/validation/fields";
import { Constants } from "@/types/database";

import { REPAIR_STATUSES } from "./status";

const reportedFault = requiredText("Describe the fault", { min: 3, max: 2000 });

// -----------------------------------------------------------------------------
// Intake (new repair)
// -----------------------------------------------------------------------------

/**
 * The intake form is flat so it maps directly onto form fields. Either an
 * existing customer is chosen (customerId) or new customer details are
 * entered; the same for the device. The transform checks the relevant
 * sub-schema and returns a structured result.
 */
export const repairIntakeSchema = z
  .object({
    /** Generated once per form; makes double submits create one repair. */
    intakeKey: uuidSchema,
    customerId: z.string().trim().optional(),
    customerFullName: z.string().optional(),
    customerPhone: z.string().optional(),
    customerEmail: z.string().optional(),
    deviceId: z.string().trim().optional(),
    deviceType: z.string().optional(),
    deviceBrand: z.string().optional(),
    deviceModel: z.string().optional(),
    deviceSerialNumber: z.string().optional(),
    deviceColour: z.string().optional(),
    reportedFault,
    intakeCondition: optionalText(1000),
    estimateAmount: optionalMoneySchema,
    currency: currencySchema,
    promisedAt: optionalDateSchema,
  })
  .transform((value, ctx) => {
    let customer:
      | { kind: "existing"; id: string }
      | ({ kind: "new" } & z.output<typeof customerFieldsSchema>);

    if (value.customerId) {
      const id = uuidSchema.safeParse(value.customerId);
      if (!id.success) {
        ctx.addIssue({
          code: "custom",
          path: ["customerId"],
          message: "Choose the customer again.",
        });
        return z.NEVER;
      }
      customer = { kind: "existing", id: id.data };
    } else {
      const parsed = customerFieldsSchema.safeParse({
        fullName: value.customerFullName,
        phone: value.customerPhone,
        email: value.customerEmail,
      });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const field = String(issue.path[0]);
          ctx.addIssue({
            code: "custom",
            path: [`customer${field[0]!.toUpperCase()}${field.slice(1)}`],
            message: issue.message,
          });
        }
        return z.NEVER;
      }
      customer = { kind: "new", ...parsed.data };
    }

    let device:
      | { kind: "existing"; id: string }
      | ({ kind: "new" } & z.output<typeof deviceFieldsSchema>);

    if (value.deviceId) {
      const id = uuidSchema.safeParse(value.deviceId);
      if (!id.success || customer.kind === "new") {
        ctx.addIssue({
          code: "custom",
          path: ["deviceId"],
          message: "Choose the device again.",
        });
        return z.NEVER;
      }
      device = { kind: "existing", id: id.data };
    } else {
      const parsed = deviceFieldsSchema.safeParse({
        deviceType: value.deviceType,
        brand: value.deviceBrand,
        model: value.deviceModel,
        serialNumber: value.deviceSerialNumber,
        colour: value.deviceColour,
      });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const field = String(issue.path[0]);
          ctx.addIssue({
            code: "custom",
            path: [`device${field[0]!.toUpperCase()}${field.slice(1)}`],
            message: issue.message,
          });
        }
        return z.NEVER;
      }
      device = { kind: "new", ...parsed.data };
    }

    return {
      intakeKey: value.intakeKey,
      customer,
      device,
      reportedFault: value.reportedFault,
      intakeCondition: value.intakeCondition,
      estimateAmount: value.estimateAmount,
      currency: value.currency,
      promisedAt: value.promisedAt,
    };
  });

export type RepairIntakeInput = z.input<typeof repairIntakeSchema>;
export type RepairIntakeValues = z.output<typeof repairIntakeSchema>;

export const REPAIR_INTAKE_FIELDS = [
  "customerId",
  "customerFullName",
  "customerPhone",
  "customerEmail",
  "deviceId",
  "deviceType",
  "deviceBrand",
  "deviceModel",
  "deviceSerialNumber",
  "deviceColour",
  "reportedFault",
  "intakeCondition",
  "estimateAmount",
  "currency",
  "promisedAt",
] as const;

// -----------------------------------------------------------------------------
// Diagnosis, estimate and job details
// -----------------------------------------------------------------------------

export const repairDetailsSchema = z.object({
  reportedFault,
  intakeCondition: optionalText(1000),
  diagnosis: optionalText(4000),
  estimateAmount: optionalMoneySchema,
  currency: currencySchema,
  promisedAt: optionalDateSchema,
});

export type RepairDetailsInput = z.input<typeof repairDetailsSchema>;
export type RepairDetailsValues = z.output<typeof repairDetailsSchema>;

export const REPAIR_DETAILS_FIELDS = [
  "reportedFault",
  "intakeCondition",
  "diagnosis",
  "estimateAmount",
  "currency",
  "promisedAt",
] as const;

// -----------------------------------------------------------------------------
// Status change
// -----------------------------------------------------------------------------

const repairStatusSchema = z.enum(REPAIR_STATUSES, {
  error: "Choose a status.",
});

export const changeStatusSchema = z.object({
  repairJobId: uuidSchema,
  expectedStatus: repairStatusSchema,
  newStatus: repairStatusSchema,
  note: optionalText(500),
});

export type ChangeStatusInput = z.input<typeof changeStatusSchema>;

// -----------------------------------------------------------------------------
// Notes and attachments
// -----------------------------------------------------------------------------

export const repairVisibilitySchema = z.enum(
  Constants.public.Enums.repair_visibility,
  { error: "Choose who can see this." },
);

export const repairNoteSchema = z.object({
  repairJobId: uuidSchema,
  visibility: repairVisibilitySchema,
  body: requiredText("Write the note", { max: 2000 }),
});

export type RepairNoteInput = z.input<typeof repairNoteSchema>;

export const attachmentMetadataSchema = z.object({
  repairJobId: uuidSchema,
  visibility: repairVisibilitySchema,
  caption: optionalText(200),
});
