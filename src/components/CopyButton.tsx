"use client";

import { useState } from "react";

/** Copies a value (like a game User ID) and says so for a moment. */
export function CopyButton({ value, label = "কপি" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        });
      }}
      className="rounded-sm px-2 py-0.5 text-xs font-semibold shadow-[inset_0_0_0_1.5px_var(--line)] hover:bg-chalk hover:text-ink"
      aria-live="polite"
    >
      {done ? "কপি হয়েছে" : label}
    </button>
  );
}
