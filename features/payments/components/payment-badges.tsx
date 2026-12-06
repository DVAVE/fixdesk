import {
  Ban,
  HandCoins,
  PiggyBank,
  Undo2,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { PAYMENT_KIND_LABELS, type PaymentKind } from "../constants";

/** Badges carry an icon and text as well as colour. */

const BADGE_BASE =
  "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap";

const KIND_STYLES: Record<
  PaymentKind,
  { icon: LucideIcon; className: string }
> = {
  deposit: { icon: PiggyBank, className: "bg-info/10 text-info" },
  payment: { icon: HandCoins, className: "bg-success/10 text-success" },
  refund: { icon: Undo2, className: "bg-warning/10 text-warning" },
};

export function PaymentKindBadge({
  kind,
  className,
}: {
  kind: PaymentKind;
  className?: string;
}) {
  const { icon: Icon, className: style } = KIND_STYLES[kind];
  return (
    <span className={cn(BADGE_BASE, style, className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {PAYMENT_KIND_LABELS[kind]}
    </span>
  );
}

export function VoidedBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(BADGE_BASE, "bg-muted text-muted-foreground", className)}
    >
      <Ban className="size-3.5" aria-hidden="true" />
      Voided
    </span>
  );
}
