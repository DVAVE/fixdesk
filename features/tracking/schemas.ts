import { z } from "zod";

import { NOTICE_METHODS, PAYABLE_METHODS } from "@/features/payments/constants";
import { Constants } from "@/types/database";

/**
 * Shape of public.get_repair_tracking(). The response is parsed rather than
 * cast, so an unexpected change in the database function fails loudly
 * instead of rendering wrong information to customers.
 */

const businessSchema = z.object({
  name: z.string(),
  phone: z.string(),
  city: z.string(),
  address: z.string().nullable(),
});

const repairStatusSchema = z.enum(Constants.public.Enums.repair_status);
const timestamp = z.string().min(1);

/**
 * private.repair_customer_view(): the customer-safe view of one repair,
 * shared by the public tracking page and customer accounts.
 */
export const customerRepairViewSchema = z.object({
  business: businessSchema,
  repair: z.object({
    reference: z.string(),
    status: repairStatusSchema,
    reported_fault: z.string(),
    device_type: z.enum(Constants.public.Enums.device_type),
    device_brand: z.string(),
    device_model: z.string(),
    estimate_amount: z.string().nullable(),
    currency: z.enum(Constants.public.Enums.currency_code),
    promised_at: z.string().nullable(),
    received_at: timestamp,
    completed_at: timestamp.nullable(),
    collected_at: timestamp.nullable(),
  }),
  balance: z.object({
    net_paid: z.string(),
    balance_due: z.string().nullable(),
  }),
  deposit: z.object({
    required: z.string().nullable(),
    /** Still needed before work can start; null once paid or not needed. */
    outstanding: z.string().nullable(),
  }),
  payment_options: z.object({
    pesepay: z.boolean(),
    methods: z.array(
      z.object({
        method: z.enum(PAYABLE_METHODS),
        account_name: z.string(),
        account_number: z.string(),
        bank_name: z.string().nullable(),
        branch: z.string().nullable(),
        instructions: z.string().nullable(),
      }),
    ),
  }),
  payment_notices: z.array(
    z.object({
      method: z.enum(NOTICE_METHODS),
      amount: z.string(),
      status: z.enum(["pending", "confirmed", "rejected"]),
      review_note: z.string().nullable(),
      created_at: timestamp,
    }),
  ),
  payments: z.array(
    z.object({
      kind: z.enum(Constants.public.Enums.payment_kind),
      method: z.enum(Constants.public.Enums.payment_method),
      amount: z.string(),
      recorded_at: timestamp,
    }),
  ),
  history: z.array(z.object({ status: repairStatusSchema, at: timestamp })),
  updates: z.array(z.object({ body: z.string(), at: timestamp })),
  photos: z.array(
    z.object({
      id: z.uuid(),
      storage_path: z.string(),
      caption: z.string().nullable(),
      at: timestamp,
    }),
  ),
});

const okSchema = customerRepairViewSchema.extend({
  state: z.literal("ok"),
  expires_at: timestamp,
});

export const trackingResponseSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("not_found") }),
  z.object({ state: z.literal("revoked"), business: businessSchema }),
  z.object({ state: z.literal("expired"), business: businessSchema }),
  okSchema,
]);

export type TrackingResponse = z.infer<typeof trackingResponseSchema>;
export type TrackingOk = z.infer<typeof okSchema>;
export type CustomerRepairViewData = z.infer<typeof customerRepairViewSchema>;
export type CustomerPaymentMethod =
  CustomerRepairViewData["payment_options"]["methods"][number];
export type CustomerPaymentNotice =
  CustomerRepairViewData["payment_notices"][number];
export type TrackingBusiness = z.infer<typeof businessSchema>;
