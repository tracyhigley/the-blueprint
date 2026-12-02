// The "This Month" page's picks: up to 3 project ids for one calendar month.
// Stored in settings.month_picks. A pick list from an earlier month reads as
// empty, so each month starts fresh without anyone clearing anything.

export const MONTH_PICK_LIMIT = 3;

export type MonthPicks = { month: string; ids: string[] };

/** "2026-12-02" → "2026-12". */
export function monthKey(ymd: string): string {
  return ymd.slice(0, 7);
}

/** "2026-12" → "December". */
export function monthName(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
}

export function normalizeMonthPicks(raw: unknown, currentMonth: string): string[] {
  const r = raw as { month?: unknown; ids?: unknown } | null;
  if (!r || r.month !== currentMonth || !Array.isArray(r.ids)) return [];
  return r.ids
    .filter((id): id is string => typeof id === "string")
    .slice(0, MONTH_PICK_LIMIT);
}
