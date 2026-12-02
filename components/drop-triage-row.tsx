"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import clsx from "clsx";
import { hardDeleteItem, triageDropItem } from "@/lib/actions";
import { EditableText } from "@/components/editable-text";
import { FlagIcon, type FlagKind } from "@/components/flag-icons";
import { Kbd } from "@/components/kbd";
import { LinkifiedText } from "@/components/linkified-text";
import { useShortcut } from "@/lib/shortcuts";
import type { Box, Destination } from "@/lib/categories";
import type { Item } from "@/lib/types";

// Field Notes row, two compact lines:
//
//   [edge]  [PROJECT TASKS|MAINT TASKS]  Title (editable)          [Building ▼]
//           ⏱ 30m   urgent (Maint Tasks)     Delete · Send
//
// 4-px coloured left edge tracks the destination so a glance reads where
// each row will land. The destination toggle is the only place the user
// decides; the rest is metadata.

export function DropTriageRow({
  item,
  boxes,
}: {
  item: Item;
  boxes: Box[];
}) {
  const [boxKey, setBoxKey] = useState<string>(
    item.area ?? item.category ?? "",
  );
  const [dest, setDest] = useState<Destination>("COUNTER");
  const [minutes, setMinutes] = useState<string>(
    item.minutes != null ? String(item.minutes) : "",
  );
  const [urgent, setUrgent] = useState(item.urgent);
  const [pending, startTransition] = useTransition();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const boxSelectRef = useRef<HTMLSelectElement>(null);
  const minutesInputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  // Track whether the focused element lives inside this row so per-row
  // shortcuts only fire on the row the user is looking at.
  useEffect(() => {
    function check() {
      const el = document.activeElement;
      setFocused(!!wrapperRef.current?.contains(el));
    }
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", check);
    return () => {
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", check);
    };
  }, []);

  // The row-level shortcuts. Only one row's listeners fire because they're
  // all gated on `focused`. Inputs auto-skip — typing "u" in the title
  // contenteditable won't toggle Urgent.
  useShortcut("1", () => setDest("ATM"), {
    label: "Send to Project Tasks",
    group: "Field Notes",
    options: { enabled: focused },
  });
  useShortcut("2", () => setDest("COUNTER"), {
    label: "Send to Maint Tasks",
    group: "Field Notes",
    options: { enabled: focused },
  });
  useShortcut("u", () => dest === "COUNTER" && setUrgent((v) => !v), {
    label: "Toggle Urgent",
    group: "Field Notes",
    options: { enabled: focused && dest === "COUNTER" },
  });
  useShortcut("enter", () => send(), {
    label: "Send",
    group: "Field Notes",
    // Only at row-level (don't conflict with EditableText's blur-on-Enter).
    options: { enabled: focused },
  });
  useShortcut("b", () => boxSelectRef.current?.focus(), {
    label: "Focus building dropdown",
    group: "Field Notes",
    options: { enabled: focused },
  });
  useShortcut("t", () => minutesInputRef.current?.focus(), {
    label: "Focus minutes",
    group: "Field Notes",
    options: { enabled: focused },
  });
  useShortcut("x", () => deleteThought(), {
    label: "Delete thought",
    group: "Field Notes",
    options: { enabled: focused },
  });
  // Escape from inside a field returns focus to the row wrapper, so j/k
  // work again immediately.
  useShortcut("escape", () => wrapperRef.current?.focus(), {
    label: "Back to row",
    group: "Field Notes",
    options: { enabled: focused, allowInInputs: true },
  });

  function send() {
    if (!boxKey) {
      toast.error("Pick a box first.");
      // Drop the user into the box select so they can pick by keyboard.
      boxSelectRef.current?.focus();
      return;
    }
    startTransition(async () => {
      try {
        await triageDropItem(item.id, {
          box_key: boxKey,
          dest,
          minutes: minutes ? Number(minutes) : null,
          energy: null,
          urgent: dest === "COUNTER" ? urgent : false,
        });
        const label = boxes.find((b) => b.key === boxKey)?.label ?? boxKey;
        toast.success(
          dest === "COUNTER"
            ? `Sent to Maint Tasks · ${label}.`
            : `Sent to Project Tasks · ${label}.`,
        );
        window.dispatchEvent(new CustomEvent("field-notes:advance"));
      } catch (e: any) {
        toast.error(e?.message ?? "Couldn't send.");
      }
    });
  }

  function deleteThought() {
    startTransition(async () => {
      try {
        await hardDeleteItem(item.id);
        toast.success("Deleted.");
        window.dispatchEvent(new CustomEvent("field-notes:advance"));
      } catch (e: any) {
        toast.error(e?.message ?? "Couldn't delete.");
      }
    });
  }

  return (
    <div
      ref={wrapperRef}
      tabIndex={0}
      data-drop-row="true"
      className={clsx(
        "group bg-paper-panel/40 hover:bg-paper-panel/60 relative overflow-hidden rounded-sm border transition outline-none",
        // The whole row is focusable. When the wrapper itself is focused
        // (j/k navigation), give it a strong brass ring so the user sees
        // exactly which thought is "armed". When focus is on a child
        // input, dim it.
        "focus:ring-brass focus-within:ring-brass/40 focus-within:ring-1 focus:ring-2",
        dest === "COUNTER" ? "border-rust/30" : "border-teal/30",
      )}
    >
      {/* Coloured left edge — the at-a-glance signal */}
      <div
        className={clsx(
          "absolute top-0 bottom-0 left-0 w-[4px]",
          dest === "COUNTER" ? "bg-rust" : "bg-teal",
        )}
      />

      {/* Line 1 — destination + title + box (the primary path) */}
      <div className="flex items-center gap-3 py-2.5 pr-4 pl-6">
        <DestSegment dest={dest} onChange={setDest} />
        <EditableText
          itemId={item.id}
          field="title"
          initial={item.title}
          className="paper-task-title min-w-0 flex-1"
          placeholder="(no title)"
        />
        <select
          ref={boxSelectRef}
          value={boxKey}
          onChange={(e) => setBoxKey(e.target.value)}
          className={clsx(
            "focus:border-brass shrink-0 rounded-sm border px-2 py-1 font-mono text-[11px] transition outline-none",
            boxKey
              ? "border-brass/50 text-brass"
              : "border-paper-line text-ink-mute",
          )}
        >
          <option value="" className="bg-paper-bg">
            — pick building —
          </option>
          {boxes.map((b) => (
            <option key={b.key} value={b.key} className="bg-paper-bg">
              {b.label}
            </option>
          ))}
        </select>
      </div>

      {/* Notes carried in from Future Tasks (link, notes, "was due…") */}
      {item.notes && (
        <div className="text-ink-dim pr-4 pb-2 pl-6 text-[12px] break-words whitespace-pre-line">
          <LinkifiedText text={item.notes} />
        </div>
      )}

      {/* Line 2 — metadata + actions, anchored right */}
      <div className="border-paper-line/30 bg-paper-bg/20 flex flex-wrap items-center gap-3 border-t py-1.5 pr-3 pl-6">
        <Minutes
          value={minutes}
          onChange={setMinutes}
          inputRef={minutesInputRef}
        />

        {dest === "COUNTER" && (
          <div className="flex items-center gap-1">
            <FlagToggle
              on={urgent}
              onChange={setUrgent}
              kind="urgent"
              label="Urgent (U)"
              color="text-amber-700"
            />
          </div>
        )}

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={deleteThought}
            disabled={pending}
            title="Delete"
            className="text-ink-mute/60 hover:bg-rust/10 hover:text-rust rounded-sm px-2 py-1 font-mono text-[10px] tracking-wider transition"
          >
            DELETE
          </button>
          <button
            onClick={send}
            disabled={pending || !boxKey}
            title="Press Enter"
            className="brass-button flex items-center gap-1.5 px-3 py-1 font-mono text-[10px] tracking-[0.18em] disabled:opacity-40"
          >
            {pending ? (
              "..."
            ) : (
              <>
                <span>→ SEND</span>
                {focused && (
                  <Kbd keys="enter" size="xs" className="text-[#2a1c08]/70" />
                )}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// Compact two-button segmented control. Active half is filled with its
// destination color so it reads from across the screen.
function DestSegment({
  dest,
  onChange,
}: {
  dest: Destination;
  onChange: (next: Destination) => void;
}) {
  return (
    <div className="border-paper-line/60 bg-paper-bg/40 flex shrink-0 overflow-hidden rounded-sm border">
      <SegmentButton
        active={dest === "ATM"}
        onClick={() => onChange("ATM")}
        accent="teal"
        hint="1"
      >
        PROJECT TASKS
      </SegmentButton>
      <SegmentButton
        active={dest === "COUNTER"}
        onClick={() => onChange("COUNTER")}
        accent="rust"
        hint="2"
      >
        MAINT TASKS
      </SegmentButton>
    </div>
  );
}

function SegmentButton({
  active,
  onClick,
  accent,
  hint,
  children,
}: {
  active: boolean;
  onClick: () => void;
  accent: "teal" | "rust";
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={hint ? `Press ${hint}` : undefined}
      className={clsx(
        "px-2.5 py-1 font-mono text-[10px] tracking-[0.18em] transition",
        active && accent === "teal" && "bg-teal text-paper-bg",
        active && accent === "rust" && "bg-rust text-paper-bg",
        !active && "text-ink-mute/70 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

// Minutes input with inline ⏱ glyph + unit suffix.
function Minutes({
  value,
  onChange,
  inputRef,
}: {
  value: string;
  onChange: (v: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  return (
    <span
      className={clsx(
        "bg-paper-bg/40 focus-within:border-brass inline-flex shrink-0 items-baseline gap-1 rounded-sm border px-1.5 py-0.5 transition",
        value ? "border-brass/40" : "border-paper-line",
      )}
    >
      <span
        className={clsx(
          "font-mono text-[10px]",
          value ? "text-brass/70" : "text-ink-mute/60",
        )}
      >
        ⏱
      </span>
      <input
        ref={inputRef}
        type="number"
        min={0}
        max={1440}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="—"
        className="text-ink w-10 [appearance:textfield] bg-transparent text-right font-mono text-[11px] outline-none [&::-webkit-inner-spin-button]:hidden [&::-webkit-outer-spin-button]:hidden"
      />
      <span className="text-ink-mute/60 font-mono text-[9px]">min</span>
    </span>
  );
}

function FlagToggle({
  on,
  onChange,
  kind,
  label,
  color,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  kind: FlagKind;
  label: string;
  color: string;
}) {
  return (
    <button
      onClick={() => onChange(!on)}
      title={label}
      className={clsx(
        "flex h-6 w-6 items-center justify-center rounded-sm border leading-none transition",
        on
          ? `border-current ${color}`
          : "border-paper-line text-ink-mute/40 hover:border-brass/40 hover:text-ink-mute",
      )}
    >
      <FlagIcon kind={kind} filled={on} size={12} />
    </button>
  );
}
