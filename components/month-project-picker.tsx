"use client";
// Pick / remove the projects shown on the This Month page.

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setMonthPick } from "@/lib/plan-actions";

export type MonthChoice = { id: string; label: string };

export function MonthProjectPicker({ choices }: { choices: MonthChoice[] }) {
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();

  function add() {
    if (!value) return;
    startTransition(async () => {
      try {
        await setMonthPick(value, true);
        setValue("");
      } catch (e: any) {
        toast.error(e?.message ?? "Couldn't add that project.");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={pending}
        className="border-paper-line bg-paper-panel/40 text-ink max-w-full rounded-sm border px-3 py-2 text-[14px]"
      >
        <option value="">Pick a project…</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={add}
        disabled={pending || !value}
        className="rounded-sm border border-brass px-4 py-2 font-mono text-[12px] uppercase tracking-[0.14em] text-brass transition hover:bg-brass/10 disabled:opacity-50"
      >
        Add
      </button>
    </div>
  );
}

export function MonthRemoveButton({ projectId }: { projectId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            await setMonthPick(projectId, false);
          } catch (e: any) {
            toast.error(e?.message ?? "Couldn't remove it.");
          }
        })
      }
      className="text-ink-mute hover:text-brass font-mono text-[11px] tracking-wider disabled:opacity-50"
    >
      Remove
    </button>
  );
}
