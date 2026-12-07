import { z } from "zod";

import { customerRepairViewSchema } from "@/features/tracking/schemas";

/** How a repair reaches a customer account. */
export const LINKED_VIA = ["saved", "email"] as const;
export type LinkedVia = (typeof LINKED_VIA)[number];

export const LINKED_VIA_LABELS: Record<LinkedVia, string> = {
  saved: "Saved from link",
  email: "Matched by email",
};

/** Shape of public.get_my_repair(). Parsed, never cast. */
export const myRepairResponseSchema = customerRepairViewSchema.extend({
  state: z.literal("ok"),
  linked_via: z.enum(LINKED_VIA),
});

export type MyRepairResponse = z.infer<typeof myRepairResponseSchema>;
