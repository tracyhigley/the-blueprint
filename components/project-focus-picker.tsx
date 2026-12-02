"use client";
// Dropdown on Today's Project Focus card — picks (or clears) the one project
// that's today's focus.

import { useTransition } from "react";
import { toast } from "sonner";
import { setProjectFocus } from "@/lib/plan-actions";

export function ProjectFocusPicker({
  choices,
  value,
}: {
  choices: { id: string; label: string }[];
  value: string | null;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <select
      value={value ?? ""}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value || null;
        startTransition(async () => {
          try {
            await setProjectFocus(next);
          } catch (err: any) {
            toast.error(err?.message ?? "Couldn't save your focus.");
          }
        });
      }}
      className="border-paper-line bg-paper-panel/40 text-ink w-full max-w-full rounded-sm border px-3 py-2.5 text-[15px] md:max-w-[560px]"
    >
      <option value="">Choose today&rsquo;s focus…</option>
      {choices.map((c) => (
        <option key={c.id} value={c.id}>
          {c.label}
        </option>
      ))}
    </select>
  );
}
