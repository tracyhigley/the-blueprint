// Today's Project Focus: one project id for one calendar day, stored in
// settings.project_focus. A pick from an earlier day reads as "none".

export function normalizeProjectFocus(
  raw: unknown,
  today: string,
): string | null {
  const r = raw as { date?: unknown; id?: unknown } | null;
  if (!r || r.date !== today || typeof r.id !== "string") return null;
  return r.id;
}
