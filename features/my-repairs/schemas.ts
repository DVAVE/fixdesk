import { z } from "zod";

import { customerRepairViewSchema } from "@/features/tracking/schemas";

/** How a repair reaches a customer account. */
export const LINKED_VIA = ["saved", "customer", "email"] as const;
export type LinkedVia = (typeof LINKED_VIA)[number];

export const LINKED_VIA_LABELS: Record<LinkedVia, string> = {
  saved: "Saved from link",
  customer: "Same customer record",
  email: "Matched by email",
};

/** Links the customer (or the shop) can remove; email matches cannot be. */
export function isRemovableLink(linkedVia: LinkedVia): boolean {
  return linkedVia !== "email";
}

/** Shape of public.get_my_repair(). Parsed, never cast. */
export const myRepairResponseSchema = customerRepairViewSchema.extend({
  state: z.literal("ok"),
  linked_via: z.enum(LINKED_VIA),
});

export type MyRepairResponse = z.infer<typeof myRepairResponseSchema>;
