import {
  CircleCheck,
  CircleSlash,
  CircleX,
  Clock,
  FileCheck,
  Inbox,
  Undo2,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

import {
  PARTS_REQUEST_STATUS_LABELS,
  type PartsRequestStatus,
  SUPPLIER_QUOTE_STATUS_LABELS,
  type SupplierQuoteStatus,
} from "../constants";

/**
 * Status badges with an icon and text label as well as a colour, so status
 * is never communicated by colour alone.
 */

type Style = { icon: LucideIcon; className: string };

const BADGE_BASE =
  "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap";

const REQUEST_STYLES: Record<PartsRequestStatus, Style> = {
  open: { icon: Inbox, className: "bg-info/10 text-info" },
  accepted: { icon: CircleCheck, className: "bg-success/10 text-success" },
  cancelled: { icon: CircleX, className: "bg-muted text-muted-foreground" },
};

export function PartsRequestStatusBadge({
  status,
  className,
}: {
  status: PartsRequestStatus;
  className?: string;
}) {
  const { icon: Icon, className: tone } = REQUEST_STYLES[status];
  return (
    <span className={cn(BADGE_BASE, tone, className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {PARTS_REQUEST_STATUS_LABELS[status]}
    </span>
  );
}

const QUOTE_STYLES: Record<SupplierQuoteStatus, Style> = {
  submitted: { icon: FileCheck, className: "bg-primary/10 text-primary" },
  withdrawn: { icon: Undo2, className: "bg-muted text-muted-foreground" },
  accepted: { icon: CircleCheck, className: "bg-success/10 text-success" },
  not_selected: {
    icon: CircleSlash,
    className: "bg-muted text-muted-foreground",
  },
};

export function QuoteStatusBadge({
  status,
  className,
}: {
  status: SupplierQuoteStatus | null;
  className?: string;
}) {
  if (!status) {
    return (
      <span className={cn(BADGE_BASE, "bg-warning/10 text-warning", className)}>
        <Clock className="size-3.5" aria-hidden="true" />
        Not quoted
      </span>
    );
  }
  const { icon: Icon, className: tone } = QUOTE_STYLES[status];
  return (
    <span className={cn(BADGE_BASE, tone, className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {SUPPLIER_QUOTE_STATUS_LABELS[status]}
    </span>
  );
}
