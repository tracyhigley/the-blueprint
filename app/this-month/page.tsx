// This Month — the 3 projects that matter most this calendar month, picked
// from anything Under Construction or Planning. The month heading comes from
// today's date; picks reset on their own when the month changes.

import { getBuildings } from "@/lib/categories";
import { getMonthPicks, getProjects } from "@/lib/projects";
import { todayYmd } from "@/lib/day-timezone";
import { MONTH_PICK_LIMIT, monthKey, monthName } from "@/lib/month-picks";
import {
  MonthProjectPicker,
  MonthRemoveButton,
} from "@/components/month-project-picker";

const FIRST_TASKS = 3;

export default async function ThisMonthPage() {
  const month = monthKey(todayYmd());
  const [buildings, projects, pickedIds] = await Promise.all([
    getBuildings(),
    getProjects(),
    getMonthPicks(month),
  ]);
  const buildingByKey = new Map(buildings.map((b) => [b.key, b]));
  const byId = new Map(projects.map((p) => [p.id, p]));

  // A pick that has since been completed or deleted quietly drops off.
  const picked = pickedIds
    .map((id) => byId.get(id))
    .filter((p) => p && (p.phase === "building" || p.phase === "planning"));

  const choices = projects
    .filter(
      (p) =>
        (p.phase === "building" || p.phase === "planning") &&
        !pickedIds.includes(p.id),
    )
    .sort(
      (a, b) =>
        Number(a.phase === "planning") - Number(b.phase === "planning") ||
        a.title.localeCompare(b.title),
    )
    .map((p) => ({
      id: p.id,
      label: `${buildingByKey.get(p.building)?.label ?? "Uncategorized"} — ${p.title}${p.phase === "planning" ? " (Planning)" : ""}`,
    }));

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-8 md:px-10">
      <h1 className="serif-h text-[34px] leading-tight md:text-[44px]">
        {monthName(month)}
      </h1>
      <h2 className="text-ink-dim mt-1 text-[16px]">
        3 Most Important Projects to Me this Month
      </h2>

      {picked.length < MONTH_PICK_LIMIT ? (
        <div className="mt-5">
          <MonthProjectPicker choices={choices} />
        </div>
      ) : null}

      {picked.length === 0 ? (
        <p className="text-ink-mute mt-6 text-[13px]">
          Nothing picked yet for {monthName(month)}.
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          {picked.map((p) => {
            const b = buildingByKey.get(p!.building);
            const tasks = p!.tasks.filter((t) => !t.done).slice(0, FIRST_TASKS);
            return (
              <section
                key={p!.id}
                className="border-paper-line bg-paper-panel/40 rounded-sm border px-4 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div
                      className="text-ink-mute font-mono text-[11px] tracking-[0.16em] uppercase"
                      style={b?.color ? { color: b.color } : undefined}
                    >
                      {b?.label ?? "Uncategorized"}
                    </div>
                    <div className="serif-h text-[22px] leading-tight">
                      {p!.title}
                    </div>
                  </div>
                  <MonthRemoveButton projectId={p!.id} />
                </div>
                <div className="text-ink-mute mt-2 flex flex-wrap gap-x-6 font-mono text-[12px] tracking-wider">
                  <span>Priority: {p!.priority ?? "—"}</span>
                  <span>Days to build: {p!.daysToBuild ?? "—"}</span>
                </div>
                {tasks.length > 0 ? (
                  <div className="mt-3">
                    <div className="text-ink-mute font-mono text-[10px] tracking-[0.2em] uppercase">
                      The first three tasks
                    </div>
                    <ul className="text-ink mt-1 list-disc space-y-0.5 pl-5 text-[14px]">
                      {tasks.map((t) => (
                        <li key={t.id}>{t.text}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
