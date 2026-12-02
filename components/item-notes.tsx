"use client";
import { useState } from "react";
import { LinkifiedText } from "@/components/linkified-text";

// A small "notes" button for a task row. Click it to show the task's notes
// (carried in from Future Tasks, or typed in Field Notes) under the row.
// The parent row must be `relative`; renders nothing when there are no notes.
export function ItemNotes({ notes }: { notes?: string | null }) {
  const [open, setOpen] = useState(false);
  if (!notes || !notes.trim()) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={open ? "Hide notes" : "Show notes"}
        className="border-brass/50 text-brass hover:bg-brass/15 shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] tracking-wider transition"
      >
        {open ? "notes ▴" : "notes ▾"}
      </button>
      {open && (
        <div className="bg-paper-bg border-paper-line text-ink-dim absolute top-full right-0 left-0 z-20 mt-1 rounded-sm border px-3 py-2 text-[12px] break-words whitespace-pre-line shadow-lg">
          <LinkifiedText text={notes} />
        </div>
      )}
    </>
  );
}
