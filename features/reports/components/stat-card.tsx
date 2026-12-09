import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

type Tone = "default" | "warning" | "success";

const TONE_ICON: Record<Tone, string> = {
  default: "bg-muted text-muted-foreground",
  warning: "bg-warning/15 text-warning",
  success: "bg-success/15 text-success",
};

/**
 * One figure from real records: a label, the value, an optional hint and,
 * when there is somewhere to act on it, a link to the list behind it.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  /** Warning only when the figure needs action (e.g. overdue > 0). */
  tone?: Tone;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        {Icon ? (
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-md",
              TONE_ICON[tone],
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <div className="text-2xl leading-tight font-semibold tracking-tight">
        {value}
      </div>
      {hint || href ? (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <span className="min-w-0 flex-1">{hint}</span>
          {href ? (
            <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
          ) : null}
        </p>
      ) : null}
    </>
  );

  const className =
    "grid content-start gap-2 rounded-xl border bg-card p-4 text-card-foreground";
  return href ? (
    <Link
      href={href}
      className={cn(
        className,
        "transition-colors hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
