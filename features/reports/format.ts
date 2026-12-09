/** Display helpers for report figures. */

/** "5.5 hours", "2.3 days", or "—" when nothing was finished. */
export function formatTurnaround(hours: string | null): string {
  if (hours === null) return "—";
  const value = Number(hours);
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value < 1) return "Under 1 hour";
  if (value < 24) {
    const rounded = Math.round(value * 10) / 10;
    return `${rounded} ${rounded === 1 ? "hour" : "hours"}`;
  }
  const days = Math.round((value / 24) * 10) / 10;
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** "1 repair" / "3 repairs". */
export function plural(
  n: number,
  singular: string,
  pluralForm = `${singular}s`,
) {
  return `${n.toLocaleString("en-GB")} ${n === 1 ? singular : pluralForm}`;
}
