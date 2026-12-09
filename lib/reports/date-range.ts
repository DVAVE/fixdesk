import { formatDate, todayInZimbabwe } from "@/lib/format";

/**
 * Date ranges for reports, as calendar days in Zimbabwe time. Ranges come
 * from the URL (?range=7d or ?range=custom&from=...&to=...) so a report can
 * be bookmarked or shared with a colleague.
 */

export const RANGE_PRESETS = [
  "today",
  "7d",
  "30d",
  "month",
  "last_month",
  "custom",
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

export const RANGE_LABELS: Record<RangePreset, string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  month: "This month",
  last_month: "Last month",
  custom: "Custom dates",
};

/** The database refuses longer ranges. */
export const MAX_RANGE_DAYS = 366;

export type DateRange = {
  preset: RangePreset;
  /** Inclusive, "YYYY-MM-DD". */
  from: string;
  to: string;
  /** e.g. "Last 7 days" or "1 Dec 2026 – 8 Dec 2026". */
  label: string;
  /** Set when custom dates were given but could not be used. */
  error?: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether the value is a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Days from `from` to `to` (0 when equal). */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

function presetRange(preset: Exclude<RangePreset, "custom">, today: string) {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "month":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "last_month": {
      const firstOfThisMonth = `${today.slice(0, 8)}01`;
      const lastOfPrevious = addDays(firstOfThisMonth, -1);
      return { from: `${lastOfPrevious.slice(0, 8)}01`, to: lastOfPrevious };
    }
  }
}

function isPreset(value: unknown): value is RangePreset {
  return (
    typeof value === "string" &&
    (RANGE_PRESETS as readonly string[]).includes(value)
  );
}

/**
 * The range asked for in the URL, or `fallback` when none (or a broken one)
 * was given. Never throws: bad custom dates fall back with an `error` the
 * page can show.
 */
export function resolveDateRange(
  params: { range?: string; from?: string; to?: string },
  {
    now = new Date(),
    fallback = "month",
  }: { now?: Date; fallback?: Exclude<RangePreset, "custom"> } = {},
): DateRange {
  const today = todayInZimbabwe(now);
  const fallbackRange = (error?: string): DateRange => ({
    preset: fallback,
    ...presetRange(fallback, today),
    label: RANGE_LABELS[fallback],
    ...(error ? { error } : {}),
  });

  const preset = isPreset(params.range) ? params.range : fallback;
  if (preset !== "custom") {
    return {
      preset,
      ...presetRange(preset, today),
      label: RANGE_LABELS[preset],
    };
  }

  const { from, to } = params;
  if (!isIsoDate(from) || !isIsoDate(to)) {
    return fallbackRange("Choose both a start and an end date.");
  }
  if (from > to) {
    return fallbackRange("The start date must be on or before the end date.");
  }
  if (daysBetween(from, to) >= MAX_RANGE_DAYS) {
    return fallbackRange(
      `Choose at most ${MAX_RANGE_DAYS} days. Reports for longer periods are not available yet.`,
    );
  }
  return {
    preset: "custom",
    from,
    to,
    label:
      from === to
        ? formatDate(from)
        : `${formatDate(from)} – ${formatDate(to)}`,
  };
}
