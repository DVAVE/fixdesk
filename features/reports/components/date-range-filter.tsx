import { CalendarRange, CircleAlert } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type DateRange,
  RANGE_LABELS,
  RANGE_PRESETS,
} from "@/lib/reports/date-range";
import { cn } from "@/lib/utils";

const PRESETS = RANGE_PRESETS.filter((preset) => preset !== "custom");

/**
 * Date range for a report: preset links first (one tap), then custom dates
 * in a plain GET form. Works without JavaScript and the URL is shareable.
 */
export function DateRangeFilter({
  basePath,
  range,
  today,
}: {
  basePath: string;
  range: DateRange;
  /** Latest selectable date ("YYYY-MM-DD", Zimbabwe time). */
  today: string;
}) {
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-3 sm:p-4">
      <nav aria-label="Report period" className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => {
          const active = range.preset === preset;
          return (
            <Link
              key={preset}
              href={`${basePath}?range=${preset}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-full border px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background hover:bg-muted",
              )}
            >
              {RANGE_LABELS[preset]}
            </Link>
          );
        })}
      </nav>
      <form
        action={basePath}
        method="get"
        className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <input type="hidden" name="range" value="custom" />
        <div className="grid gap-1.5 sm:w-44">
          <Label htmlFor="report-from">From</Label>
          <Input
            id="report-from"
            name="from"
            type="date"
            max={today}
            defaultValue={range.from}
            required
          />
        </div>
        <div className="grid gap-1.5 sm:w-44">
          <Label htmlFor="report-to">To</Label>
          <Input
            id="report-to"
            name="to"
            type="date"
            max={today}
            defaultValue={range.to}
            required
          />
        </div>
        <Button
          type="submit"
          variant={range.preset === "custom" ? "default" : "outline"}
        >
          <CalendarRange aria-hidden="true" />
          Show these dates
        </Button>
      </form>
      {range.error ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-sm text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {range.error} Showing {range.label.toLowerCase()} instead.
        </p>
      ) : null}
    </div>
  );
}
