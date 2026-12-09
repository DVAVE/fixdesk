import { describe, expect, it } from "vitest";

import { formatTurnaround, plural } from "@/features/reports/format";
import { businessReportSchema } from "@/features/reports/schemas";
import {
  addDays,
  daysBetween,
  isIsoDate,
  resolveDateRange,
} from "@/lib/reports/date-range";

// 10:00 on 8 Dec 2026 in Harare (08:00 UTC).
const NOW = new Date("2026-12-08T08:00:00Z");

describe("date helpers", () => {
  it("validates real calendar dates only", () => {
    expect(isIsoDate("2026-12-08")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false); // not a leap year
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("8/12/2026")).toBe(false);
    expect(isIsoDate(undefined)).toBe(false);
  });

  it("adds and counts days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-01", "2026-12-08")).toBe(7);
  });
});

describe("resolveDateRange", () => {
  const resolve = (
    params: Record<string, string>,
    fallback?: "month" | "30d",
  ) => resolveDateRange(params, { now: NOW, fallback });

  it("resolves presets in Zimbabwe time", () => {
    expect(resolve({ range: "today" })).toMatchObject({
      from: "2026-12-08",
      to: "2026-12-08",
      label: "Today",
    });
    expect(resolve({ range: "7d" })).toMatchObject({
      from: "2026-12-02",
      to: "2026-12-08",
    });
    expect(resolve({ range: "30d" })).toMatchObject({ from: "2026-11-09" });
    expect(resolve({ range: "month" })).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-08",
    });
    expect(resolve({ range: "last_month" })).toMatchObject({
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });

  it("uses Zimbabwe's date just after midnight there", () => {
    // 23:30 UTC on 31 Dec = 01:30 on 1 Jan in Harare.
    const range = resolveDateRange(
      { range: "today" },
      { now: new Date("2026-12-31T23:30:00Z") },
    );
    expect(range.from).toBe("2027-01-01");
    const lastMonth = resolveDateRange(
      { range: "last_month" },
      { now: new Date("2026-12-31T23:30:00Z") },
    );
    expect(lastMonth).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("falls back for missing or unknown presets", () => {
    expect(resolve({})).toMatchObject({ preset: "month" });
    expect(resolve({ range: "forever" }, "30d")).toMatchObject({
      preset: "30d",
    });
  });

  it("accepts valid custom dates", () => {
    expect(
      resolve({ range: "custom", from: "2026-11-15", to: "2026-11-20" }),
    ).toMatchObject({
      preset: "custom",
      from: "2026-11-15",
      to: "2026-11-20",
      label: "15 Nov 2026 – 20 Nov 2026",
    });
    expect(
      resolve({ range: "custom", from: "2026-11-15", to: "2026-11-15" }).label,
    ).toBe("15 Nov 2026");
  });

  it("explains broken custom dates and falls back", () => {
    const missing = resolve({ range: "custom", from: "2026-11-15" });
    expect(missing).toMatchObject({ preset: "month" });
    expect(missing.error).toMatch(/both a start and an end/);

    const backwards = resolve({
      range: "custom",
      from: "2026-11-20",
      to: "2026-11-15",
    });
    expect(backwards.error).toMatch(/on or before/);

    const tooLong = resolve({
      range: "custom",
      from: "2025-01-01",
      to: "2026-11-15",
    });
    expect(tooLong.error).toMatch(/at most 366 days/);

    const injected = resolve({
      range: "custom",
      from: "2026-11-15'; drop table x;--",
      to: "2026-11-20",
    });
    expect(injected.preset).toBe("month");
  });
});

describe("report formatting", () => {
  it("shows turnaround in hours or days", () => {
    expect(formatTurnaround(null)).toBe("—");
    expect(formatTurnaround("0.4")).toBe("Under 1 hour");
    expect(formatTurnaround("1.0")).toBe("1 hour");
    expect(formatTurnaround("5.5")).toBe("5.5 hours");
    expect(formatTurnaround("36.0")).toBe("1.5 days");
    expect(formatTurnaround("24.0")).toBe("1 day");
  });

  it("pluralises", () => {
    expect(plural(1, "repair")).toBe("1 repair");
    expect(plural(1250, "repair")).toBe("1,250 repairs");
  });
});

describe("businessReportSchema", () => {
  const valid = {
    from: "2026-12-01",
    to: "2026-12-08",
    repairs: {
      received: 3,
      completed: 1,
      collected: 0,
      avg_turnaround_hours: null,
    },
    cancelled: 0,
    open_by_status: { received: 2 },
    overdue: 1,
    outstanding: [{ currency: "USD", amount: "95.00", repairs: 2 }],
    pending_notices: 0,
    money: [],
    money_by_method: [],
    top_brands: [{ brand: "Samsung", count: 2 }],
    daily: [{ day: "2026-12-08", received: 3, completed: 1 }],
    parts: { requests: 0, quotes: 0, accepted: 0, open: 0 },
  };

  it("accepts the database's shape", () => {
    expect(businessReportSchema.parse(valid)).toEqual(valid);
  });

  it("rejects unexpected values instead of showing them", () => {
    expect(() =>
      businessReportSchema.parse({ ...valid, overdue: -1 }),
    ).toThrow();
    expect(() =>
      businessReportSchema.parse({
        ...valid,
        outstanding: [{ currency: "EUR", amount: "1.00", repairs: 1 }],
      }),
    ).toThrow();
    expect(() =>
      businessReportSchema.parse({
        ...valid,
        open_by_status: { exploded: 1 },
      }),
    ).toThrow();
  });
});
