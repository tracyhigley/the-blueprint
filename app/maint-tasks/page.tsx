import { Fragment } from "react";
import Link from "next/link";
import clsx from "clsx";
import { getItemsByBox } from "@/lib/data";
import { getBuildings } from "@/lib/categories";
import { buildCounterGroups, UNASSIGNED_AREA_KEY } from "@/lib/counter-groups";
import { EditableText, EditableFlag } from "@/components/editable-text";
import { AreaPill } from "@/components/area-pill";
import { NewCounterItemRow } from "@/components/new-counter-item-row";
import {
  CounterSectionedLists,
  type CounterSectionGroup,
} from "@/components/counter-sectioned-lists";
import type { SortableItem } from "@/components/sortable-list";
import { TodayToggle } from "@/components/today-toggle";
import { CounterDoneButton } from "@/components/counter-done-button";
import { DeleteItemButton } from "@/components/delete-item-button";
import { fmtHoursFromMinutes } from "@/lib/format-hours";
import type { Item } from "@/lib/types";
import {
  MAINT_GROUP_LABELS,
  maintGroupFor,
  type MaintGroup,
} from "@/lib/maint-groups";

type Filter = "all" | "urgent" | "quick" | MaintGroup;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "urgent", label: "Urgent" },
  { key: "quick", label: "Quick (5–15)" },
];

// Second row: the same two maintenance groups as the Today page's cards.
const GROUP_FILTERS: MaintGroup[] = ["general", "business"];

// Top-level sections on the page: Urgent first (flat list), then the two
// maintenance groups with their buildings nested underneath. Unassigned
// items — and any building not listed in lib/maint-groups.ts — fall under
// General Life, matching maintGroupFor().
type PageSection = "urgent" | MaintGroup;
const PAGE_SECTIONS: Record<PageSection, { rank: number; title: string }> = {
  urgent: { rank: 0, title: "Urgent" },
  general: { rank: 1, title: "General Life Maintenance Tasks" },
  business: { rank: 2, title: "Business & Creative Maintenance Tasks" },
};
function pageSectionFor(groupKey: string): PageSection {
  if (groupKey === "urgent") return "urgent";
  return (
    maintGroupFor(groupKey === UNASSIGNED_AREA_KEY ? null : groupKey) ??
    "general"
  );
}

const VALID_FILTERS: readonly Filter[] = [
  "all",
  "urgent",
  "quick",
  ...GROUP_FILTERS,
];

function sumMinutes(items: Item[]): number {
  return items.reduce((sum, item) => sum + (item.minutes ?? 0), 0);
}

// "2 hrs, 15 minutes" for the section headings' Today counter.
function formatHrsMin(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs} ${hrs === 1 ? "hr" : "hrs"}, ${mins} ${mins === 1 ? "minute" : "minutes"}`;
}

function formatMinutesShort(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

/** Next may pass a single string or repeated keys as `string[]`. */
function firstQuery(v: string | string[] | undefined): string | undefined {
  if (v === undefined) return undefined;
  return Array.isArray(v) ? v[0] : v;
}

function coerceFilter(raw: string | undefined): Filter {
  const r = raw ?? "all";
  return VALID_FILTERS.includes(r as Filter) ? (r as Filter) : "all";
}

function applyFilter(items: Item[], f: Filter): Item[] {
  switch (f) {
    case "urgent":
      return items.filter((i) => i.urgent);
    case "quick":
      return items.filter(
        (i) => (i.minutes ?? 0) >= 5 && (i.minutes ?? 0) <= 15,
      );
    case "general":
    case "business":
      return items.filter((i) => maintGroupFor(i.area) === f);
    case "all":
    default:
      return items;
  }
}

export default async function CounterPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const sp = await searchParams;
  const active = coerceFilter(firstQuery(sp.filter));
  const [counterItems, buildings] = await Promise.all([
    getItemsByBox("COUNTER"),
    getBuildings(),
  ]);
  // Project Tasks pulled onto Today create a linked Item in this same
  // COUNTER box (so they show on the Today docket) — but they belong to
  // Project Tasks, not Maint Tasks, so they're excluded here entirely.
  // Custom blocks added from the Docket work the same way: tagged
  // CUSTOM_BLOCK so they show on Today but never land on Maint Tasks.
  // Items finished from Today's docket (state "done") drop off here —
  // see completeTodayItem.
  const all = counterItems.filter(
    (it) =>
      !it.sourceTaskId && it.tag !== "CUSTOM_BLOCK" && it.state !== "done",
  );
  const filtered = applyFilter(all, active);
  const filterTotals: Record<Filter, number> = {
    all: sumMinutes(all),
    urgent: sumMinutes(applyFilter(all, "urgent")),
    quick: sumMinutes(applyFilter(all, "quick")),
    general: sumMinutes(applyFilter(all, "general")),
    business: sumMinutes(applyFilter(all, "business")),
  };
  const todayMinutes = sumMinutes(
    all.filter((it) => (it.todayOrder ?? null) !== null),
  );

  // Per-section Today vs. total, from the unfiltered list so the numbers
  // don't shift when a filter is applied.
  const sectionStats: Record<string, string> = {};
  const sectionTotals: Record<string, { today: number; total: number }> = {};
  for (const g of buildCounterGroups(all, buildings)) {
    const key = pageSectionFor(g.key);
    const t = (sectionTotals[key] ??= { today: 0, total: 0 });
    t.total += sumMinutes(g.items);
    t.today += sumMinutes(
      g.items.filter((it) => (it.todayOrder ?? null) !== null),
    );
  }
  for (const [key, t] of Object.entries(sectionTotals)) {
    if (key === "urgent") continue;
    sectionStats[key] =
      `Today: ${formatHrsMin(t.today)} out of ${formatHrsMin(t.total)}`;
  }

  const boxOpts = buildings.map((b) => ({ key: b.key, label: b.label }));
  const counterGroups: CounterSectionGroup[] = buildCounterGroups(
    filtered,
    buildings,
  )
    .map((g) => ({ g, section: pageSectionFor(g.key) }))
    // Stable sort keeps building order inside each section.
    .sort(
      (a, b) => PAGE_SECTIONS[a.section].rank - PAGE_SECTIONS[b.section].rank,
    )
    .map(({ g, section }) => ({
      key: g.key,
      title: g.title,
      color: g.color,
      section: { key: section, title: PAGE_SECTIONS[section].title },
      hideTitle: section === "urgent",
      items: g.items.map(
        (it): SortableItem => ({
          id: it.id,
          content: <CounterRow item={it} boxes={boxOpts} />,
        }),
      ),
    }));

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 md:px-10">
      <h1 className="serif-h text-[28px] leading-tight md:text-[36px]">
        Maint Tasks
      </h1>
      <p className="text-ink-dim mt-1 text-[13px]">
        Obligations — what has to happen.
      </p>
      <p className="text-ink-mute mt-1 font-mono text-[11px] tracking-wider">
        {fmtHoursFromMinutes(todayMinutes)} hours marked Today
      </p>

      <details className="group mt-6" open>
        <summary className="text-ink-mute hover:text-brass cursor-pointer list-none font-mono text-[10px] tracking-[0.24em]">
          <span className="inline-block transition-transform group-open:rotate-90">
            ›
          </span>{" "}
          {active === "all"
            ? "FILTER"
            : `FILTER · ${(active === "general" || active === "business"
                ? MAINT_GROUP_LABELS[active]
                : active
              ).toUpperCase()}`}
        </summary>
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Fragment key={f.key}>
                <Link
                  href={
                    f.key === "all"
                      ? "/maint-tasks"
                      : `/maint-tasks?filter=${f.key}`
                  }
                  className={clsx(
                    "rounded-sm border px-4 py-1.5 font-mono text-[11px] tracking-wider transition",
                    active === f.key
                      ? "border-brass bg-brass/10 text-brass"
                      : "border-paper-line text-ink-mute hover:border-brass/40 hover:text-brass",
                  )}
                >
                  {`${f.label}: ${formatMinutesShort(filterTotals[f.key])}`}
                </Link>
                {f.key === "all" ? (
                  <span
                    className="border-paper-line text-ink-mute rounded-sm border px-4 py-1.5 font-mono text-[11px] tracking-wider"
                    title="Total minutes across everything marked Today"
                  >
                    {`Today: ${formatMinutesShort(todayMinutes)}`}
                  </span>
                ) : null}
              </Fragment>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {GROUP_FILTERS.map((g) => (
              <Link
                key={g}
                href={`/maint-tasks?filter=${g}`}
                className={clsx(
                  "rounded-sm border px-4 py-1.5 font-mono text-[11px] tracking-wider transition",
                  active === g
                    ? "border-brass bg-brass/10 text-brass"
                    : "border-paper-line text-ink-mute hover:border-brass/40 hover:text-brass",
                )}
              >
                {`${MAINT_GROUP_LABELS[g]}: ${formatMinutesShort(filterTotals[g])}`}
              </Link>
            ))}
          </div>
        </div>
      </details>

      <div className="mt-6">
        <div className="mb-3">
          <NewCounterItemRow boxes={boxOpts} initialArea="" />
        </div>
        {filtered.length === 0 ? (
          <p className="text-ink-mute mt-4 text-[13px]">
            {active === "all"
              ? "Nothing on Maint Tasks yet."
              : "No items match this filter."}
          </p>
        ) : (
          <CounterSectionedLists
            listKey={active}
            syncSignature={counterGroups
              .map((g) => `${g.key}:${g.items.map((i) => i.id).join(",")}`)
              .join("|")}
            groups={counterGroups}
            sectionStats={sectionStats}
          />
        )}
      </div>
    </div>
  );
}

/** Matches Project Tasks row `AreaPill` chip sizing. */
const COUNTER_AREA_PILL_CLASS =
  // Wider so long area labels (e.g. "Home & Garden") don't truncate.
  "!max-h-7 max-w-[9.25rem] shrink-0 !py-0.5 !pl-1.5 !pr-1 !text-[9px] !leading-tight border-brass/40 bg-paper-bg/20";

function CounterRow({
  item,
  boxes,
}: {
  item: Item;
  boxes: { key: string; label: string }[];
}) {
  const onToday = (item.todayOrder ?? null) !== null;
  return (
    <div
      className={clsx(
        "bg-paper-panel/40 flex min-w-0 items-start gap-3 rounded-sm border px-3 py-2 transition",
        onToday
          ? "border-brass/40"
          : item.urgent
            ? "border-amber-500/45"
            : "border-paper-line/60",
      )}
    >
      {item.urgent ? (
        <div
          className="w-1 shrink-0 self-stretch rounded-sm bg-amber-500"
          aria-hidden
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-3">
          <AreaPill
            itemId={item.id}
            initial={item.area}
            options={boxes}
            className={COUNTER_AREA_PILL_CLASS}
          />
          <EditableText
            itemId={item.id}
            field="title"
            initial={item.title}
            className={clsx(
              "paper-task-title min-w-0 flex-1 truncate",
              onToday ? "text-ink" : "text-ink-mute",
            )}
            placeholder="(no title)"
          />
          <span className="text-ink-mute flex shrink-0 items-baseline justify-end gap-1 font-mono text-[11px] whitespace-nowrap tabular-nums">
            <EditableText
              itemId={item.id}
              field="minutes"
              initial={item.minutes}
              className="w-16 max-w-[4.5rem] min-w-[3.25rem] bg-transparent px-0 text-right text-[11px] tabular-nums"
              numeric
              placeholder="—"
            />
            <span>min</span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <EditableFlag
              itemId={item.id}
              field="urgent"
              initial={item.urgent}
              kind="urgent"
              className="text-amber-700"
            />
          </div>
          <TodayToggle itemId={item.id} on={onToday} size="sm" />
          <CounterDoneButton itemId={item.id} />
          <DeleteItemButton itemId={item.id} />
        </div>
      </div>
    </div>
  );
}
