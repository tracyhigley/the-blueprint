// The Docket — today's tasks, grouped into four cards (The Wellness Center,
// General Life Maintenance, Business & Creative Maintenance, Currently Under
// Construction → now Today's Project Focus). App home.
//
// If today's day_inputs row hasn't been built yet, show a single calm
// "Build my day" entry. Once she's been through the wizard, show the cards.
//
// No more timed schedule — tasks used to be laid out as blocks against a
// start/end clock. Now each card is just "what's marked Today from this
// source," in whatever order she's dragged it to.

import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getItemsByBox, getDayInputs } from "@/lib/data";
import { getBuildings } from "@/lib/categories";
import { getProjectFocus, getProjects } from "@/lib/projects";
import { maintGroupFor } from "@/lib/maint-groups";
import {
  projectFocusGroup,
  underConstructionMinutes,
} from "@/lib/under-construction";
import { ProjectFocusPicker } from "@/components/project-focus-picker";
import { ProjectTaskDoneToggle } from "@/components/project-task-done-toggle";
import { ProjectTaskSunToggle } from "@/components/project-task-sun-toggle";
import { CustomBlockForm } from "@/components/custom-block-form";
import { DocketDayRange } from "@/components/docket-day-range";
import { UnsealGlow } from "@/components/unseal-glow";
import { SortableList, type SortableItem } from "@/components/sortable-list";
import { TodayDoneToggle } from "@/components/today-done-toggle";
import { TodayEveningToggle } from "@/components/today-evening-toggle";
import { TodayUrgentToggle } from "@/components/today-urgent-toggle";
import { AreaPill } from "@/components/area-pill";
import { BuildingTag } from "@/components/building-tag";
import { EditableText } from "@/components/editable-text";
import { ItemNotes } from "@/components/item-notes";
import { EditableProjectTaskMinutes } from "@/components/editable-project-task-minutes";
import type { DayInputs } from "@/lib/types";
import { fmtHoursFromMinutes } from "@/lib/format-hours";
import { SKIP_FIELD_NOTES_LANDING_COOKIE } from "@/lib/nav-cookies";
import { BuildPromptGreeting } from "@/components/build-prompt-greeting";
import { DayScratchpad } from "@/components/day-scratchpad";
import { TodayHoursSummary } from "@/components/today-hours-summary";
import { TodayEndOfDayEditor } from "@/components/today-end-of-day-editor";
import { MaintStartHint } from "@/components/maint-start-hint";
import { todayYmd, zonedDayOfMonth } from "@/lib/day-timezone";
import { getRoutineDay } from "@/lib/routine-data";
import { scoreDay } from "@/lib/routine";
import { RoutineScoreTiles } from "@/components/routine-score-tiles";

// Today rows for these daily defaults get a LOG button that opens the
// matching routine checklist (see lib/actions.ts for the defaults).
const ROUTINE_LOG_LINKS: Record<string, { href: string; label: string }> = {
  "DAILY_WELLNESS_CENTER:MORNING_SCORE": {
    href: "/routine?slot=morning",
    label: "LOG MORNING",
  },
  "DAILY_WELLNESS_CENTER:AFTERNOON_SCORE": {
    href: "/routine?slot=lunch",
    label: "LOG LUNCH",
  },
};

const DAY_GREETINGS = [
  "Today",
  "Today is going to be great!",
  "Have fun today",
];

type TodayRow = {
  itemId: string;
  title: string;
  notes?: string | null;
  minutes: number | null;
  evening: boolean;
  urgent: boolean;
  tag?: string | null;
  area?: string | null; // raw building key — Maint Tasks rows only
  buildingLabel?: string;
  buildingColor?: string;
  projectId?: string; // set for Project Tasks rows
  taskId?: string; // set for Project Tasks rows (== item.sourceTaskId)
};

export default async function DocketPage() {
  const date = todayYmd();
  const cookieStore = await cookies();
  const skipDropLanding =
    cookieStore.get(SKIP_FIELD_NOTES_LANDING_COOKIE)?.value === "1";

  const [
    counterItems,
    dayRow,
    dropItems,
    buildings,
    projects,
    routineChecked,
    focusId,
  ] = await Promise.all([
      getItemsByBox("COUNTER"),
      getDayInputs(date),
      getItemsByBox("DROP"),
      getBuildings(),
      getProjects(),
      getRoutineDay(date),
      getProjectFocus(date),
    ]);

  // Anything in Field Notes → open there first (fresh session / login). Once you’ve
  // built today, respect “take me to Today” via cookie from nav / wizard exit.
  if (dropItems.length > 0 && (!dayRow || !skipDropLanding)) {
    redirect("/field-notes");
  }

  // No day built yet → calm entry.
  if (!dayRow) {
    return <BuildPrompt />;
  }

  const inputs: DayInputs = {
    date,
    hoursAvailable: Number(dayRow.hours_available),
    creative: dayRow.creative as DayInputs["creative"],
    probSolv: dayRow.prob_solv as DayInputs["probSolv"],
    tieBreak: dayRow.tie_break as DayInputs["tieBreak"],
    endOfDay: dayRow.end_of_day,
  };

  const greeting = DAY_GREETINGS[zonedDayOfMonth() % DAY_GREETINGS.length];

  const buildingByKey = new Map(buildings.map((b) => [b.key, b]));
  const wellnessCenterBuilding = buildings.find(
    (b) => b.key === "THE_WELLNESS_CENTER",
  );

  // Everything currently on today's plan, still open (not done/skipped).
  // Project-Task-linked items are left out: a task checked on its Project
  // Plan is what puts it on Today now (Currently Under Construction card),
  // so any leftover "+ TODAY" links would just double it up.
  const todayItems = counterItems.filter(
    (it) =>
      !it.sourceTaskId &&
      (it.todayOrder ?? null) !== null &&
      it.state !== "done" &&
      it.state !== "skipped",
  );

  const wellnessCenterRows: TodayRow[] = [];
  const generalLifeRows: TodayRow[] = [];
  const businessCreativeRows: TodayRow[] = [];

  for (const it of todayItems) {
    // Maint task (incl. custom quick-adds) — building lives on the item.
    const building = it.area ? buildingByKey.get(it.area) : undefined;
    const row: TodayRow = {
      itemId: it.id,
      title: it.title,
      notes: it.notes ?? null,
      minutes: it.minutes ?? null,
      evening: !!it.evening,
      urgent: !!it.urgent,
      tag: it.tag ?? null,
      area: it.area ?? null,
      buildingLabel: building?.label ?? it.area ?? undefined,
      buildingColor: building?.color,
    };
    if (
      wellnessCenterBuilding &&
      it.area === wellnessCenterBuilding.key &&
      (it.tag ?? "").startsWith("DAILY_")
    ) {
      // The fixed daily defaults stay in The Wellness Center card.
      wellnessCenterRows.push(row);
    } else if (maintGroupFor(it.area) === "business") {
      businessCreativeRows.push(row);
    } else if (maintGroupFor(it.area) === "general") {
      // No-building items (custom quick-adds) land here too, since
      // that's where the "+ ADD A CUSTOM TASK" button lives.
      generalLifeRows.push(row);
    }
  }

  const buildingOpts = buildings.map((b) => ({ key: b.key, label: b.label }));

  // Today's Project Focus: one project, Under Construction or Planning. A
  // pick that has since been completed or deleted quietly drops off.
  const focusChoices = projects
    .filter((p) => p.phase === "building" || p.phase === "planning")
    .sort(
      (a, b) =>
        Number(a.phase === "planning") - Number(b.phase === "planning") ||
        a.title.localeCompare(b.title),
    );
  const focusProject = focusChoices.find((p) => p.id === focusId) ?? null;
  const focus = focusProject ? projectFocusGroup(focusProject, date) : null;
  const ucMinutes = focus ? underConstructionMinutes([focus]) : 0;

  // Evening-marked tasks are left out — this total is compared against the
  // hours left before End of Day, and evening tasks happen after that.
  const totalTodayMinutes =
    todayItems.reduce(
      (sum, it) => sum + (it.evening ? 0 : (it.minutes ?? 0)),
      0,
    ) + ucMinutes;

  // Evening-marked Maint tasks are left out — they happen after End of Day,
  // so they shouldn't push the "Begin Maint Tasks at…" time earlier.
  const maintMinutes = [...generalLifeRows, ...businessCreativeRows].reduce(
    (sum, r) => sum + (r.evening ? 0 : (r.minutes ?? 0)),
    0,
  );

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 md:px-10 md:py-10">
      <UnsealGlow />
      <div className="flex items-start gap-4">
        <div className="shrink-0">
          <div className="serif-h text-ink text-[28px] md:text-[32px]">
            {greeting}
          </div>
          <DocketDayRange
            date={inputs.date}
            hoursAvailable={inputs.hoursAvailable}
            endOfDay={inputs.endOfDay}
          />
          <Link
            href="/build?step=1"
            title="Press g b"
            className="text-ink-mute hover:text-brass mt-2 block font-mono text-[10px] tracking-[0.18em]"
          >
            ↻ REBUILD DAY
          </Link>
          <TodayHoursSummary
            date={inputs.date}
            endOfDay={inputs.endOfDay}
            totalTodayMinutes={totalTodayMinutes}
          />
          <TodayEndOfDayEditor date={inputs.date} endOfDay={inputs.endOfDay} />
          <MaintStartHint
            date={inputs.date}
            endOfDay={inputs.endOfDay}
            maintMinutes={maintMinutes}
          />
        </div>
        <DayScratchpad
          date={inputs.date}
          initial={dayRow.scratchpad ?? null}
          className="min-w-0 flex-1"
        />
      </div>

      <div className="mt-8 space-y-6">
        <TodayCard
          title="The Wellness Center"
          color={wellnessCenterBuilding?.color}
          tint={wellnessCenterBuilding?.color ?? "#b5853a"}
          rows={wellnessCenterRows}
          buildingMode="none"
          buildingOpts={buildingOpts}
          emptyLabel="Nothing marked Today for The Wellness Center."
          footer={
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <Link
                  href="/routine?slot=morning"
                  className="text-ink-mute hover:text-brass font-mono text-[10px] tracking-[0.18em]"
                >
                  TODAY&rsquo;S SCORES
                </Link>
                <Link
                  href="/routine?slot=evening"
                  className="border-paper-line text-ink-mute hover:border-brass/40 hover:text-brass rounded-sm border px-2 py-0.5 font-mono text-[10px] tracking-wider whitespace-nowrap transition"
                >
                  ☾ LOG EVENING
                </Link>
              </div>
              <RoutineScoreTiles scores={scoreDay(routineChecked)} size="sm" />
            </div>
          }
        />
        <TodayCard
          title="General Life Maintenance"
          tint="#eab308"
          rows={generalLifeRows}
          buildingMode="editable"
          buildingOpts={buildingOpts}
          emptyLabel="Nothing marked Today for General Life Maintenance."
          footer={
            <div className="mt-3">
              <CustomBlockForm />
            </div>
          }
        />
        <TodayCard
          title="Business & Creative Maintenance"
          tint="#a855f7"
          rows={businessCreativeRows}
          buildingMode="editable"
          buildingOpts={buildingOpts}
          emptyLabel="Nothing marked Today for Business & Creative Maintenance."
        />
        <div
          className="border-paper-line/60 rounded-sm border p-5 md:p-8"
          style={{ backgroundColor: "#3b82f61f" }}
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="serif-h text-ink text-[26px] md:text-[32px]">
              Today&rsquo;s Project Focus
            </h2>
            <span className="text-ink-mute shrink-0 font-mono text-[16px] tracking-wider tabular-nums">
              {fmtHoursFromMinutes(ucMinutes)}h
            </span>
          </div>
          <ProjectFocusPicker
            value={focusProject?.id ?? null}
            choices={focusChoices.map((p) => ({
              id: p.id,
              label: `${buildingByKey.get(p.building)?.label ?? "Uncategorized"} — ${p.title}${p.phase === "planning" ? " (Planning)" : ""}`,
            }))}
          />
          {focus && focusProject ? (
            <div className="mt-6">
              <Link
                href={`/project-plans/project/${focus.projectId}`}
                className="text-ink hover:text-brass block text-[24px] leading-tight font-bold md:text-[30px]"
              >
                {buildingByKey.get(focus.building)?.label ?? focus.building}:{" "}
                {focus.projectTitle}
              </Link>
              {focus.tasks.length === 0 ? (
                <p className="text-ink-mute mt-3 text-[14px]">
                  No checked tasks — open the plan to check some off.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {focus.tasks.map((t) => (
                    <div
                      key={t.taskId}
                      className="bg-paper-panel/40 border-paper-line/60 flex min-w-0 items-center gap-3 rounded-sm border px-4 py-3"
                    >
                      <ProjectTaskDoneToggle
                        projectId={focus.projectId}
                        taskId={t.taskId}
                      />
                      <ProjectTaskSunToggle
                        projectId={focus.projectId}
                        taskId={t.taskId}
                        initial={t.sun}
                      />
                      <span className="paper-task-title min-w-0 flex-1 truncate text-[17px]">
                        {t.text}
                      </span>
                      <span className="text-ink-mute flex shrink-0 items-baseline justify-end gap-1 font-mono text-[12px] whitespace-nowrap tabular-nums">
                        <EditableProjectTaskMinutes
                          projectId={focus.projectId}
                          taskId={t.taskId}
                          initial={t.minutes}
                        />
                        <span>min</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-ink-mute mt-4 text-[14px]">
              Pick the one project you&rsquo;re focusing on today.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function sumMinutes(rows: TodayRow[]): number {
  return rows.reduce((sum, r) => sum + (r.minutes ?? 0), 0);
}

function TodayCard({
  title,
  color,
  tint,
  rows,
  buildingMode,
  buildingOpts,
  emptyLabel,
  footer,
}: {
  title: string;
  color?: string;
  /** Base hex color (no alpha) for a slight background tint on the card. */
  tint?: string;
  rows: TodayRow[];
  buildingMode: "editable" | "tag" | "none";
  buildingOpts: { key: string; label: string }[];
  emptyLabel: string;
  footer?: React.ReactNode;
}) {
  const items: SortableItem[] = rows.map((row) => ({
    id: row.itemId,
    content: (
      <TodayRowContent
        row={row}
        buildingMode={buildingMode}
        buildingOpts={buildingOpts}
      />
    ),
  }));

  return (
    <div
      className="border-paper-line/60 rounded-sm border p-4"
      style={{ backgroundColor: tint ? `${tint}1f` : undefined }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {color && (
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: color }}
              aria-hidden
            />
          )}
          <h2 className="serif-h text-ink text-[18px]">{title}</h2>
        </div>
        <span className="text-ink-mute shrink-0 font-mono text-[14px] tracking-wider tabular-nums">
          {fmtHoursFromMinutes(sumMinutes(rows))}h
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-ink-mute text-[13px]">{emptyLabel}</p>
      ) : (
        <SortableList items={items} />
      )}
      {footer}
    </div>
  );
}

const ROW_AREA_PILL_CLASS =
  "!max-h-7 max-w-[9.25rem] shrink-0 !py-0.5 !pl-1.5 !pr-1 !text-[9px] !leading-tight border-brass/40 bg-paper-bg/20";

function TodayRowContent({
  row,
  buildingMode,
  buildingOpts,
}: {
  row: TodayRow;
  buildingMode: "editable" | "tag" | "none";
  buildingOpts: { key: string; label: string }[];
}) {
  return (
    <div className="bg-paper-panel/40 border-paper-line/60 relative flex min-w-0 items-center gap-3 rounded-sm border px-3 py-2">
      <TodayDoneToggle itemId={row.itemId} />
      <TodayEveningToggle itemId={row.itemId} initial={row.evening} />
      <TodayUrgentToggle itemId={row.itemId} initial={row.urgent} />
      {buildingMode === "editable" && (
        <AreaPill
          itemId={row.itemId}
          initial={row.area}
          options={buildingOpts}
          className={ROW_AREA_PILL_CLASS}
        />
      )}
      {buildingMode === "tag" && row.buildingLabel && (
        <BuildingTag label={row.buildingLabel} color={row.buildingColor} />
      )}
      <EditableText
        itemId={row.itemId}
        field="title"
        initial={row.title}
        className="paper-task-title min-w-0 flex-1 truncate"
        placeholder="(no title)"
      />
      {row.tag && ROUTINE_LOG_LINKS[row.tag] ? (
        <Link
          href={ROUTINE_LOG_LINKS[row.tag].href}
          className="border-brass/50 text-brass hover:bg-brass/15 shrink-0 rounded-sm border px-2 py-0.5 font-mono text-[10px] tracking-wider whitespace-nowrap transition"
        >
          {ROUTINE_LOG_LINKS[row.tag].label} →
        </Link>
      ) : null}
      <ItemNotes notes={row.notes} />
      <span className="text-ink-mute flex shrink-0 items-baseline justify-end gap-1 font-mono text-[11px] whitespace-nowrap tabular-nums">
        {row.projectId && row.taskId ? (
          <EditableProjectTaskMinutes
            projectId={row.projectId}
            taskId={row.taskId}
            initial={row.minutes}
          />
        ) : (
          <EditableText
            itemId={row.itemId}
            field="minutes"
            initial={row.minutes}
            numeric
            className="w-16 max-w-[4.5rem] min-w-[3.25rem] bg-transparent px-0 text-right text-[11px] tabular-nums"
            placeholder="—"
          />
        )}
        <span>min</span>
      </span>
    </div>
  );
}

function BuildPrompt() {
  return (
    <div className="relative mx-auto flex min-h-[80vh] max-w-[640px] flex-col items-start justify-center px-4 md:px-10">
      <div className="lamp-glow absolute inset-0 -z-0 opacity-50" />
      <div className="relative">
        <BuildPromptGreeting />
        <h1 className="serif-h text-ink mt-3 text-[36px] leading-tight md:text-[48px]">
          Let&rsquo;s build today.
        </h1>
        <p className="text-ink-dim mt-3 max-w-[480px]">
          Answer your questions to begin building your day.
        </p>
        <Link
          href="/build?step=1"
          className="brass-button mt-10 inline-block px-8 py-3 font-mono text-[10px] tracking-[0.24em]"
        >
          BUILD TODAY
        </Link>
      </div>
    </div>
  );
}
