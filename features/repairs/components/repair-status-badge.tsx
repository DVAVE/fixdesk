import {
  CircleCheck,
  CircleX,
  Clock,
  Inbox,
  PackageCheck,
  PackageSearch,
  Search,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { REPAIR_STATUS_LABELS, type RepairStatus } from "../status";

/**
 * Status badge. Each status has its own icon and text label as well as a
 * colour, so status is never communicated by colour alone.
 */
const STATUS_STYLES: Record<
  RepairStatus,
  { icon: LucideIcon; className: string }
> = {
  received: {
    icon: Inbox,
    className: "bg-secondary text-secondary-foreground",
  },
  diagnosing: { icon: Search, className: "bg-info/10 text-info" },
  awaiting_approval: { icon: Clock, className: "bg-warning/10 text-warning" },
  awaiting_parts: {
    icon: PackageSearch,
    className: "bg-warning/10 text-warning",
  },
  in_repair: { icon: Wrench, className: "bg-primary/10 text-primary" },
  ready_for_collection: {
    icon: CircleCheck,
    className: "bg-success/10 text-success",
  },
  collected: {
    icon: PackageCheck,
    className: "bg-muted text-muted-foreground",
  },
  cancelled: { icon: CircleX, className: "bg-destructive/10 text-destructive" },
};

export function RepairStatusBadge({
  status,
  label = REPAIR_STATUS_LABELS[status],
  className,
}: {
  status: RepairStatus;
  /** Override the staff wording, e.g. with the customer-facing label. */
  label?: string;
  className?: string;
}) {
  const { icon: Icon, className: tone } = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        tone,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
