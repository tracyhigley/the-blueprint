"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import { toast } from "sonner";
import { formatEndOfDay12h, parseTimeOnDate } from "@/lib/daily-plan";
import { saveDayInputsPartial } from "@/lib/actions";
import { markPreferTodayOverDropLanding } from "@/lib/nav-client";
import { buildCounterGroups, UNASSIGNED_AREA_KEY } from "@/lib/counter-groups";
import { fmtHrsMin } from "@/lib/format-hours";
import { MAINT_GROUP_LABELS, maintGroupFor } from "@/lib/maint-groups";
import { DropTriageRow } from "@/components/drop-triage-row";
import { EditableText } from "@/components/editable-text";
import { NewCounterItemRow } from "@/components/new-counter-item-row";
import { TodayToggle } from "./today-toggle";
import type { DayInputs, Item } from "@/lib/types";
import type { Box } from "@/lib/categories";
import { useShortcut } from "@/lib/shortcuts";
import { Kbd } from "./kbd";

const STEPS = [
  { n: 1, title: "End Time" },
  { n: 2, title: "Field Notes" },
  { n: 3, title: "Maint Tasks" },
  { n: 4, title: "Time Left" },
] as const;

export function BuildWizard({
  step,
  inputs,
  dropItems,
  counterItems,
  buildings,
  maintItems,
  projectMinutes,
}: {
  step: number;
  inputs: DayInputs;
  dropItems: Item[];
  counterItems: Item[];
  buildings: Box[];
  maintItems: Item[];
  projectMinutes: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const total = STEPS.length;
  function next() {
    router.push(`/build?step=${step + 1}`);
  }

  function prev() {
    if (step === 1) {
      markPreferTodayOverDropLanding();
      router.push("/");
    } else if (step === 3 && dropItems.length === 0) {
      // Field Notes (step 2) is empty and auto-skipped going forward —
      // skip it going backward too, or Back would just bounce off it.
      router.push(`/build?step=1`);
    } else router.push(`/build?step=${step - 1}`);
  }

  function finish() {
    markPreferTodayOverDropLanding();
    router.push("/");
  }

  // Esc → back. Enter advances on steps without editable text fields.
  useShortcut("escape", prev, {
    label: "Back / cancel",
    group: "Build day",
    options: { allowInInputs: true },
  });
  useShortcut(
    "enter",
    () => {
      if (step === 3) next();
    },
    {
      label: "Continue",
      group: "Build day",
      options: { enabled: step === 3 },
    },
  );

  return (
    <div className="relative mx-auto flex min-h-[80vh] max-w-[1100px] flex-col px-4 py-12 md:px-10">
      <Progress step={step} total={total} />

      <div className="mt-12 flex-1">
        {step === 1 && (
          <DaySetupStep
            inputs={inputs}
            date={inputs.date}
            onNext={next}
            pending={pending}
            startTransition={startTransition}
          />
        )}
        {step === 2 && (
          <DropStep
            dropItems={dropItems}
            buildings={buildings}
            onNext={next}
          />
        )}
        {step === 3 && (
          <ReviewStep buildings={buildings} items={maintItems} onNext={next} />
        )}
        {step === 4 && (
          <TimeLeftStep
            inputs={inputs}
            counterItems={counterItems}
            projectMinutes={projectMinutes}
            onFinish={finish}
          />
        )}
      </div>

      <div className="text-ink-mute mt-8 flex items-center justify-between font-mono text-[10px] tracking-[0.18em]">
        <button
          onClick={prev}
          className="hover:text-brass flex items-center gap-2"
          disabled={pending}
        >
          <Kbd keys="escape" size="xs" />
          <span>← {step === 1 ? "CANCEL" : "BACK"}</span>
        </button>
        <Link
          href="/"
          className="hover:text-brass"
          onClick={() => markPreferTodayOverDropLanding()}
        >
          SKIP &amp; OPEN
        </Link>
      </div>
    </div>
  );
}

function Progress({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
        <div
          key={n}
          className={clsx(
            "h-[3px] flex-1 rounded-full transition",
            n < step
              ? "bg-brass"
              : n === step
                ? "bg-brass-bright"
                : "bg-paper-line",
          )}
        />
      ))}
    </div>
  );
}

// Step 1: end-of-day time only.
function DaySetupStep({
  inputs,
  date,
  onNext,
  pending,
  startTransition,
}: {
  inputs: DayInputs;
  date: string;
  onNext: () => void;
  pending: boolean;
  startTransition: (fn: () => Promise<void>) => void;
}) {
  const [endOfDay, setEndOfDay] = useState(() => {
    try {
      return formatEndOfDay12h(inputs.endOfDay, date);
    } catch {
      return inputs.endOfDay;
    }
  });
  function submit() {
    let normalizedEnd: string;
    let hoursAvailable: number;
    try {
      normalizedEnd = formatEndOfDay12h(endOfDay.trim(), date);
      const end = parseTimeOnDate(normalizedEnd, date);
      const ms = end.getTime() - Date.now();
      hoursAvailable =
        Math.round(Math.max(0, Math.min(24, ms / 3_600_000)) * 100) / 100;
    } catch {
      toast.error("Couldn’t read that time — try 4:30 PM.");
      return;
    }
    startTransition(async () => {
      try {
        await saveDayInputsPartial({
          date,
          hours_available: hoursAvailable,
          end_of_day: normalizedEnd,
          reference_now: new Date().toISOString(),
          reference_tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          rebuild: true,
        });
        onNext();
      } catch (e: unknown) {
        toast.error(e instanceof Error ? e.message : "Couldn't save.");
      }
    });
  }

  return (
    <Step
      title="When does your day end?"
      hint="Set your end-of-day time first. Next, you will clear Field Notes before choosing Maint Tasks for today."
      pending={pending}
      onSubmit={submit}
      submitLabel="NEXT"
    >
      <div className="mt-2">
        <p className="eyebrow">End of your work day</p>
        <input
          type="text"
          value={endOfDay}
          onChange={(e) => setEndOfDay(e.target.value)}
          placeholder="e.g. 4:30 PM"
          autoComplete="off"
          className="border-paper-line bg-paper-panel/60 text-ink placeholder:text-ink-mute focus:border-brass mt-3 w-full rounded-sm border px-4 py-3 font-mono text-[18px] outline-none"
        />
      </div>
    </Step>
  );
}

function DropStep({
  dropItems,
  buildings,
  onNext,
}: {
  dropItems: Item[];
  buildings: Box[];
  onNext: () => void;
}) {
  const router = useRouter();
  useEffect(() => {
    function onAdvance() {
      router.refresh();
    }
    window.addEventListener("field-notes:advance", onAdvance);
    return () => window.removeEventListener("field-notes:advance", onAdvance);
  }, [router]);

  const hasDrop = dropItems.length > 0;

  return (
    <Step
      title="Clear Field Notes first"
      hint={
        hasDrop
          ? "For each Field Notes item, choose Project Tasks or Maint Tasks, set minutes and building, then send it (or delete it)."
          : "Field Notes is clear. Continue to choose what is already on your Maint Tasks."
      }
      submitLabel="ON TO MAINT TASKS →"
      onSubmit={onNext}
      submitDisabled={hasDrop}
    >
      {hasDrop ? (
        <div className="space-y-2">
          {dropItems.map((item) => (
            <DropTriageRow
              key={item.id}
              item={item}
              boxes={buildings}
            />
          ))}
          <p className="text-ink-mute pt-2 text-[12px]">
            Finish triaging or deleting all Field Notes items to continue.
          </p>
        </div>
      ) : (
        <p className="border-paper-line/60 text-ink-mute rounded-sm border border-dashed px-4 py-5 text-center">
          No pending items in Field Notes.
        </p>
      )}
    </Step>
  );
}

// Step 3: Maint Tasks review — mirrors the standalone Maint Tasks page:
// an "Urgent" section up top, then everything else grouped by building.
function ReviewStep({
  buildings,
  items,
  onNext,
}: {
  buildings: Box[];
  items: Item[];
  onNext: () => void;
}) {
  const total = items.length;
  const groups = useMemo(
    () => buildCounterGroups(items, buildings),
    [items, buildings],
  );

  // Local "on today" tally, seeded from the server-provided items and kept
  // live as the user taps + TODAY, so the minutes counter updates as they go.
  const [onTodayIds, setOnTodayIds] = useState<Set<string>>(
    () =>
      new Set(
        items
          .filter((it) => (it.todayOrder ?? null) !== null)
          .map((it) => it.id),
      ),
  );
  const minutesById = useMemo(
    () => new Map(items.map((it) => [it.id, it.minutes ?? 0])),
    [items],
  );
  const chosenMinutes = useMemo(() => {
    let sum = 0;
    for (const id of onTodayIds) sum += minutesById.get(id) ?? 0;
    return sum;
  }, [onTodayIds, minutesById]);

  // Same top-level sections as the Maint Tasks page: Urgent, then General
  // Life, then Business & Creative, with buildings nested underneath. The two
  // maintenance sections carry a live "Today: … out of …" counter.
  const sections = useMemo(() => {
    const defs = [
      { key: "urgent", title: "Urgent", counter: false },
      {
        key: "general",
        title: `${MAINT_GROUP_LABELS.general} Tasks`,
        counter: true,
      },
      {
        key: "business",
        title: `${MAINT_GROUP_LABELS.business} Tasks`,
        counter: true,
      },
    ];
    const sectionOf = (groupKey: string) =>
      groupKey === "urgent"
        ? "urgent"
        : (maintGroupFor(groupKey === UNASSIGNED_AREA_KEY ? null : groupKey) ??
          "general");
    return defs
      .map((d) => ({
        ...d,
        groups: groups.filter((g) => sectionOf(g.key) === d.key),
      }))
      .filter((d) => d.groups.length > 0);
  }, [groups]);

  function handleToggle(id: string, next: boolean) {
    setOnTodayIds((prev) => {
      const copy = new Set(prev);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  }

  return (
    <Step
      title="What's already on Maint Tasks?"
      hint={
        total === 0
          ? "Nothing on Maint Tasks yet — add items below, or continue with an empty plan."
          : "Edit titles and minutes as needed. Tap + TODAY on what you want scheduled; add more items anytime before you continue."
      }
      submitLabel="ON TO TIME LEFT →"
      onSubmit={onNext}
    >
      <p className="text-ink-mute font-mono text-[11px] tracking-wider">
        {formatDurationFromMinutes(chosenMinutes)} chosen for today
      </p>
      <div className="mt-4 mb-4">
        <NewCounterItemRow boxes={buildings} />
      </div>
      {groups.length === 0 ? (
        <p className="border-paper-line/60 text-ink-mute rounded-sm border border-dashed px-4 py-6 text-center">
          Nothing on Maint Tasks right now.
        </p>
      ) : (
        sections.map((sec) => {
          const all = sec.groups.flatMap((g) => g.items);
          const sum = (list: Item[]) =>
            list.reduce((t, it) => t + (it.minutes ?? 0), 0);
          const todayMin = sum(all.filter((it) => onTodayIds.has(it.id)));
          return (
            <div key={sec.key} className="mt-8">
              <div className="border-paper-line flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b-2 pb-2">
                <h2 className="serif-h text-brass text-[22px] leading-tight md:text-[26px]">
                  {sec.title}
                </h2>
                {sec.counter ? (
                  <span className="text-ink-mute font-mono text-[12px] tracking-wider tabular-nums">
                    {`Today: ${fmtHrsMin(todayMin)} out of ${fmtHrsMin(sum(all))}`}
                  </span>
                ) : null}
              </div>
              {sec.groups.map((g) => (
                <MaintGroup
                  key={g.key}
                  title={g.title}
                  color={g.color}
                  hideTitle={sec.key === "urgent"}
                >
                  {g.items.map((it) => (
                    <Row
                      key={it.id}
                      item={it}
                      on={onTodayIds.has(it.id)}
                      onToggle={handleToggle}
                    />
                  ))}
                </MaintGroup>
              ))}
            </div>
          );
        })
      )}
    </Step>
  );
}

function Row({
  item,
  on,
  onToggle,
}: {
  item: Item;
  on: boolean;
  onToggle: (id: string, next: boolean) => void;
}) {
  return (
    <div
      className={clsx(
        "bg-paper-panel/40 flex items-center gap-3 rounded-sm border px-3 py-2 transition",
        on ? "border-brass/40" : "border-paper-line/60",
      )}
    >
      {item.area && (
        <span className="border-brass/40 text-brass shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[9px] tracking-wider">
          {item.area}
        </span>
      )}
      <EditableText
        itemId={item.id}
        field="title"
        initial={item.title}
        className={clsx(
          "paper-task-title min-w-0 flex-1",
          on ? "text-ink" : "text-ink-mute",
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
      <TodayToggle
        itemId={item.id}
        on={on}
        size="sm"
        onToggle={(next) => onToggle(item.id, next)}
      />
    </div>
  );
}

// Larger, building-tinted section heading — matches the standalone Maint
// Tasks page's section headings (see CounterSectionedLists).
function MaintGroup({
  title,
  color,
  hideTitle,
  children,
}: {
  title: string;
  color?: string;
  hideTitle?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-5">
      {hideTitle ? null : (
        <h3
          className={clsx(
            "font-mono text-[14px] font-semibold tracking-[0.16em] uppercase",
            !color && "text-ink-mute",
          )}
          style={color ? { color } : undefined}
        >
          — {title} —
        </h3>
      )}
      <div className="mt-2 space-y-2">{children}</div>
    </div>
  );
}

function roundHoursToMinutes(h: number): number {
  return Math.max(0, Math.round(h * 60));
}

function formatDurationFromMinutes(totalMin: number): string {
  if (totalMin <= 0) return "0 min";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m} min`;
}

// Step 4: no more slider — just the leftover time in the day window, with
// a way to go pull more from Project Plans or head straight to Today.
function TimeLeftStep({
  inputs,
  counterItems,
  projectMinutes,
  onFinish,
}: {
  inputs: DayInputs;
  counterItems: Item[];
  projectMinutes: number;
  onFinish: () => void;
}) {
  const windowMinutes = roundHoursToMinutes(Math.max(0, inputs.hoursAvailable));
  // Maint items on Today + the checked Project Plan tasks the Today page
  // shows under Currently Under Construction. Old "+ TODAY" project links
  // (sourceTaskId) are skipped — Today no longer shows them.
  const onTodayMinutes =
    counterItems
      .filter(
        (i) =>
          (i.todayOrder ?? null) !== null &&
          !i.sourceTaskId &&
          i.state !== "done" &&
          i.state !== "skipped",
      )
      .reduce((s, i) => s + (i.minutes ?? 0), 0) + projectMinutes;
  const leftoverMinutes = windowMinutes - onTodayMinutes;

  return (
    <div>
      <h1 className="serif-h text-[28px] leading-tight md:text-[36px]">
        {leftoverMinutes > 0
          ? "Time left in your day"
          : leftoverMinutes === 0
            ? "Your day is fully booked"
            : "You're over your day window"}
      </h1>
      <p className="text-ink-dim mt-2">
        {leftoverMinutes > 0
          ? `${formatDurationFromMinutes(leftoverMinutes)} still open after maintenance and Under Construction tasks on Today.`
          : leftoverMinutes === 0
            ? "Maintenance and Under Construction tasks on Today exactly fill your day window."
            : `Maintenance and Under Construction tasks on Today run ${formatDurationFromMinutes(-leftoverMinutes)} past your day window.`}
      </p>

      <div className="border-paper-line/60 bg-paper-panel/40 mt-10 rounded-sm border p-6 text-center">
        <p className="text-ink-mute font-mono text-[10px] tracking-[0.2em]">
          ON TODAY SO FAR
        </p>
        <p className="serif-h text-ink mt-2 text-[32px]">
          {formatDurationFromMinutes(onTodayMinutes)}
        </p>
        <p className="text-ink-mute mt-1 text-[12px]">
          of {formatDurationFromMinutes(windowMinutes)} available
        </p>
      </div>

      <div className="mt-12 flex flex-wrap justify-end gap-3">
        <Link
          href="/project-plans"
          className="border-paper-line text-ink-mute hover:border-brass/40 hover:text-brass rounded-sm border px-6 py-3 text-center font-mono text-[10px] tracking-[0.2em] transition"
        >
          ADD MORE FROM PROJECT PLANS
        </Link>
        <button
          onClick={onFinish}
          className="brass-button px-8 py-3 font-mono text-[10px] tracking-[0.24em]"
        >
          GO TO TODAY →
        </button>
      </div>
    </div>
  );
}

// ─── Step shell ────────────────────────────────────────────────────────────
function Step({
  title,
  hint,
  children,
  onSubmit,
  submitLabel = "NEXT",
  pending = false,
  submitDisabled = false,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
  onSubmit: () => void;
  submitLabel?: string;
  pending?: boolean;
  submitDisabled?: boolean;
}) {
  return (
    <div>
      <h1 className="serif-h text-[28px] leading-tight md:text-[36px]">
        {title}
      </h1>
      {hint ? <p className="text-ink-dim mt-2">{hint}</p> : null}
      <div className={hint ? "mt-10" : "mt-6"}>{children}</div>
      <div className="mt-12 flex justify-end">
        <button
          onClick={onSubmit}
          disabled={pending || submitDisabled}
          className="brass-button px-8 py-3 font-mono text-[10px] tracking-[0.24em] disabled:opacity-50"
        >
          {pending ? "SAVING…" : submitLabel}
        </button>
      </div>
    </div>
  );
}
