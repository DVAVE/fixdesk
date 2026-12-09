"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

type Day = { day: string; received: number; completed: number };
type Bucket = {
  key: string;
  label: string;
  /** Short axis label. */
  short: string;
  received: number;
  completed: number;
};

/** Longer ranges are shown per week so columns stay readable. */
const WEEKLY_AFTER_DAYS = 92;

const shortFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const longFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
// Plain dates are pinned to midday UTC so they never shift a day.
const asDate = (iso: string) => new Date(`${iso}T12:00:00Z`);

function toBuckets(days: Day[]): Bucket[] {
  if (days.length <= WEEKLY_AFTER_DAYS) {
    return days.map((d) => ({
      key: d.day,
      label: longFormatter.format(asDate(d.day)),
      short: shortFormatter.format(asDate(d.day)),
      received: d.received,
      completed: d.completed,
    }));
  }
  const buckets: Bucket[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const week = days.slice(i, i + 7);
    const first = week[0]!;
    const last = week[week.length - 1]!;
    buckets.push({
      key: first.day,
      label: `${shortFormatter.format(asDate(first.day))} – ${shortFormatter.format(asDate(last.day))}`,
      short: shortFormatter.format(asDate(first.day)),
      received: week.reduce((sum, d) => sum + d.received, 0),
      completed: week.reduce((sum, d) => sum + d.completed, 0),
    });
  }
  return buckets;
}

/** Clean axis ticks: 0 up to a round maximum in 1/2/5 × 10ⁿ steps. */
function axisTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ??
    10 * magnitude;
  const niceStep = Math.max(1, step);
  const top = Math.ceil(max / niceStep) * niceStep;
  const ticks: number[] = [];
  for (let t = 0; t <= top; t += niceStep) ticks.push(t);
  return ticks;
}

/**
 * Repairs received per day (per week for long ranges): one series, so the
 * heading names it and there is no legend. Hover or focus a column for the
 * exact figures; "Show as a table" lists every value without hovering.
 */
export function DailyChart({ days }: { days: Day[] }) {
  const [active, setActive] = useState<number | null>(null);
  const buckets = toBuckets(days);
  const weekly = days.length > WEEKLY_AFTER_DAYS;
  const ticks = axisTicks(Math.max(...buckets.map((b) => b.received), 0));
  const top = ticks[ticks.length - 1]!;
  const focusable = buckets.length <= 62;
  const totalReceived = buckets.reduce((sum, b) => sum + b.received, 0);

  // Selective x labels: first, middle and last.
  const labelled = new Set([
    0,
    Math.floor((buckets.length - 1) / 2),
    buckets.length - 1,
  ]);
  const activeBucket = active === null ? null : buckets[active];

  return (
    <div className="grid gap-3">
      {totalReceived === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          No repairs were received in this period.
        </p>
      ) : (
        // Top padding: room for the hover readout and the top tick label.
        <div className="flex gap-2 pt-12">
          {/* y axis */}
          <div
            className="relative h-48 w-6 shrink-0 text-right text-xs text-muted-foreground tabular-nums"
            aria-hidden="true"
          >
            {ticks.map((tick) => (
              <span
                key={tick}
                className="absolute right-0 -translate-y-1/2"
                style={{ bottom: `${(tick / top) * 100}%` }}
              >
                {tick}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-48">
              {/* gridlines */}
              {ticks.map((tick) => (
                <div
                  key={tick}
                  className="absolute inset-x-0 border-t border-border"
                  style={{ bottom: `${(tick / top) * 100}%` }}
                  aria-hidden="true"
                />
              ))}
              <div
                className={cn(
                  "absolute inset-0 flex items-end",
                  buckets.length > 60 ? "gap-px" : "gap-0.5",
                )}
                role="list"
                aria-label={`Repairs received per ${weekly ? "week" : "day"}`}
                onPointerLeave={() => setActive(null)}
              >
                {buckets.map((bucket, index) => (
                  <div
                    key={bucket.key}
                    role="listitem"
                    tabIndex={focusable ? 0 : undefined}
                    aria-label={`${bucket.label}: ${bucket.received} received, ${bucket.completed} completed`}
                    onPointerEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    onBlur={() => setActive(null)}
                    className="flex h-full min-w-0 flex-1 cursor-default items-end justify-center rounded-sm outline-none focus-visible:bg-muted"
                  >
                    <div
                      className={cn(
                        "w-full max-w-6 rounded-t-[4px] transition-colors",
                        active === index ? "bg-primary/75" : "bg-primary",
                      )}
                      style={{
                        height: `${(bucket.received / top) * 100}%`,
                      }}
                    />
                  </div>
                ))}
              </div>
              {activeBucket && active !== null ? (
                <div
                  className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-md"
                  style={{
                    left: `${Math.min(
                      Math.max(((active + 0.5) / buckets.length) * 100, 12),
                      88,
                    )}%`,
                  }}
                  aria-hidden="true"
                >
                  <p className="text-muted-foreground">{activeBucket.label}</p>
                  <p>
                    <span className="font-semibold">
                      {activeBucket.received}
                    </span>{" "}
                    received ·{" "}
                    <span className="font-semibold">
                      {activeBucket.completed}
                    </span>{" "}
                    completed
                  </p>
                </div>
              ) : null}
            </div>
            {/* x labels */}
            <div
              className="relative mt-1.5 h-4 text-xs text-muted-foreground"
              aria-hidden="true"
            >
              {buckets.map((bucket, index) =>
                labelled.has(index) ? (
                  <span
                    key={bucket.key}
                    className={cn(
                      "absolute whitespace-nowrap",
                      index === 0
                        ? "left-0"
                        : index === buckets.length - 1
                          ? "right-0"
                          : "-translate-x-1/2",
                    )}
                    style={
                      index !== 0 && index !== buckets.length - 1
                        ? { left: `${((index + 0.5) / buckets.length) * 100}%` }
                        : undefined
                    }
                  >
                    {bucket.short}
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </div>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
          Show as a table
        </summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {weekly ? "Week" : "Day"}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Received
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Completed
                </th>
              </tr>
            </thead>
            <tbody>
              {buckets.map((bucket) => (
                <tr key={bucket.key} className="border-t">
                  <td className="px-3 py-1.5">{bucket.label}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {bucket.received}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {bucket.completed}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
