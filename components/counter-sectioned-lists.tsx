"use client";

import { Fragment, useEffect, useState, useTransition } from "react";
import clsx from "clsx";
import { SortableList, type SortableItem } from "@/components/sortable-list";
import { reorderItems } from "@/lib/actions";

export type CounterSectionGroup = {
  /** "urgent" (stressor) section, then one key per building area, in display order. */
  key: string;
  title: string;
  /** Building's assigned color (hex), if any — tints the section heading. */
  color?: string;
  items: SortableItem[];
  /** Optional top-level section (e.g. Urgent / General Life / Business &
   *  Creative). A big header is drawn wherever this changes between
   *  consecutive groups. */
  section?: { key: string; title: string };
  /** Skip the small "— Title —" heading (when the section header already
   *  says the same thing, e.g. Urgent). */
  hideTitle?: boolean;
};

/** Groups are already in display order — just flatten their items in place. */
function mergeIds(groups: CounterSectionGroup[]) {
  return groups.flatMap((g) => g.items.map((i) => i.id));
}

export function CounterSectionedLists({
  groups: initialGroups,
  listKey,
  syncSignature,
  sectionStats,
}: {
  groups: CounterSectionGroup[];
  /** Filter / area — remount client buckets when the user changes filters. */
  listKey: string;
  /** Id order per section from the server; when it changes, sync local state. */
  syncSignature: string;
  /** Optional per-section note shown on the heading line, keyed by section key. */
  sectionStats?: Record<string, string>;
}) {
  const [groups, setGroups] = useState(initialGroups);
  const [, startTransition] = useTransition();

  useEffect(() => {
    setGroups(initialGroups);
  }, [listKey, syncSignature, initialGroups]);

  function handleSectionReorder(
    sectionKey: CounterSectionGroup["key"],
    nextItems: SortableItem[],
  ) {
    let fullIds: string[] = [];
    setGroups((prev) => {
      const nextGroups = prev.map((g) =>
        g.key === sectionKey ? { ...g, items: nextItems } : g,
      );
      fullIds = mergeIds(nextGroups);
      return nextGroups;
    });
    startTransition(async () => {
      await reorderItems(fullIds);
    });
  }

  if (groups.length === 0) return null;

  return (
    <div className="space-y-6">
      {groups.map((g, i) => {
        const startsSection =
          g.section != null && g.section.key !== groups[i - 1]?.section?.key;
        return (
          <Fragment key={g.key}>
            {startsSection ? (
              <div
                className={clsx(
                  "border-paper-line flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b-2 pb-2",
                  i > 0 && "!mt-12",
                )}
              >
                <h2 className="serif-h text-brass text-[26px] leading-tight md:text-[30px]">
                  {g.section!.title}
                </h2>
                {sectionStats?.[g.section!.key] ? (
                  <span className="text-ink-mute font-mono text-[12px] tracking-wider tabular-nums">
                    {sectionStats[g.section!.key]}
                  </span>
                ) : null}
              </div>
            ) : null}
            <section
              aria-labelledby={
                g.hideTitle ? undefined : `counter-section-${g.key}`
              }
              aria-label={g.hideTitle ? g.title : undefined}
            >
              {g.hideTitle ? null : (
                <h3
                  id={`counter-section-${g.key}`}
                  className={clsx(
                    "font-mono text-[14px] font-semibold tracking-[0.16em] uppercase",
                    !g.color && "text-ink-mute",
                  )}
                  style={g.color ? { color: g.color } : undefined}
                >
                  — {g.title} —
                </h3>
              )}
              <div className="mt-2">
                <SortableList
                  items={g.items}
                  onReorder={(next) => handleSectionReorder(g.key, next)}
                />
              </div>
            </section>
          </Fragment>
        );
      })}
    </div>
  );
}
