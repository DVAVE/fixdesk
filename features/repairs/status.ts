import { Constants, type Enums } from "@/types/database";

/**
 * Repair status workflow.
 *
 * The database is the authority: public.repair_status_transitions decides
 * which changes are allowed and public.change_repair_status() enforces it.
 * This copy lets the UI offer only valid next steps without an extra query.
 * tests/rls/repairs.test.ts fails if the two lists ever differ.
 */

export type RepairStatus = Enums<"repair_status">;

export const REPAIR_STATUSES = Constants.public.Enums.repair_status;

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  received: "Received",
  diagnosing: "Diagnosing",
  awaiting_approval: "Awaiting approval",
  awaiting_parts: "Awaiting parts",
  in_repair: "In repair",
  ready_for_collection: "Ready for collection",
  collected: "Collected",
  cancelled: "Cancelled",
};

/** Short explanation shown when choosing the next status. */
export const REPAIR_STATUS_DESCRIPTIONS: Record<RepairStatus, string> = {
  received: "Device checked in and waiting to be looked at.",
  diagnosing: "A technician is finding the fault.",
  awaiting_approval: "Waiting for the customer to approve the estimate.",
  awaiting_parts: "Waiting for replacement parts to arrive.",
  in_repair: "The repair is being carried out.",
  ready_for_collection: "Repair finished; the customer can collect the device.",
  collected: "The customer has collected the device. The job is closed.",
  cancelled: "The repair will not go ahead. The job is closed.",
};

export const REPAIR_STATUS_TRANSITIONS: Record<
  RepairStatus,
  readonly RepairStatus[]
> = {
  received: ["diagnosing", "cancelled"],
  diagnosing: ["awaiting_approval", "awaiting_parts", "in_repair", "cancelled"],
  awaiting_approval: ["awaiting_parts", "in_repair", "cancelled"],
  awaiting_parts: ["in_repair", "cancelled"],
  in_repair: ["awaiting_parts", "ready_for_collection", "cancelled"],
  ready_for_collection: ["in_repair", "collected"],
  collected: [],
  cancelled: [],
};

export function nextRepairStatuses(
  status: RepairStatus,
): readonly RepairStatus[] {
  return REPAIR_STATUS_TRANSITIONS[status];
}

export function canTransition(from: RepairStatus, to: RepairStatus): boolean {
  return REPAIR_STATUS_TRANSITIONS[from].includes(to);
}

/** Collected and cancelled repairs are read-only. */
export function isRepairClosed(status: RepairStatus): boolean {
  return status === "collected" || status === "cancelled";
}

/**
 * Before work starts. A required deposit must be paid (or waived by the
 * owner) before a repair leaves these statuses, except to be cancelled.
 * Mirrors private.is_pre_repair_status().
 */
export const PRE_REPAIR_STATUSES = [
  "received",
  "diagnosing",
  "awaiting_approval",
] as const satisfies readonly RepairStatus[];

export function isPreRepairStatus(status: RepairStatus): boolean {
  return (PRE_REPAIR_STATUSES as readonly RepairStatus[]).includes(status);
}

/** Statuses of repairs that are still being worked on. */
export const OPEN_REPAIR_STATUSES = REPAIR_STATUSES.filter(
  (status) => !isRepairClosed(status),
);

export function isRepairStatus(value: unknown): value is RepairStatus {
  return (
    typeof value === "string" &&
    (REPAIR_STATUSES as readonly string[]).includes(value)
  );
}
