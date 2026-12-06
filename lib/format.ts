/**
 * Display formatting. Times are shown in Zimbabwe time (CAT, UTC+2) so the
 * server-rendered output matches what staff see on the shop clock regardless
 * of where the server runs.
 */

const TIME_ZONE = "Africa/Harare";
// en-GB: day-month-year order as used in Zimbabwe, without the extra
// zero-padding and comma that the en-ZW locale data adds.
const LOCALE = "en-GB";

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: TIME_ZONE,
});

const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIME_ZONE,
});

/** "5 Dec 2026" from a timestamp or a "YYYY-MM-DD" date. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  // Plain dates have no time zone; pin them to midday UTC so they never
  // shift to the previous or next day when formatted.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00Z`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

/** "5 Dec 2026, 14:30" */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormatter.format(date);
}

const isoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: TIME_ZONE,
});

/** Today's date in Zimbabwe as "YYYY-MM-DD" (for date-input checks). */
export function todayInZimbabwe(now: Date = new Date()): string {
  return isoDateFormatter.format(now);
}

/** Phone number for display: "+263 77 123 4567" for Zimbabwe mobiles. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "—";
  const zw = /^\+263(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return zw ? `+263 ${zw[1]} ${zw[2]} ${zw[3]}` : e164;
}
