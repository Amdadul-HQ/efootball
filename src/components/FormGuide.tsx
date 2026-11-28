const LOOK = {
  W: { label: "জয়", short: "জ", cls: "bg-[#2fb36b] text-[#04140b]" },
  D: { label: "ড্র", short: "ড্র", cls: "bg-[#9aa8a0] text-[#0b130f]" },
  L: { label: "হার", short: "হা", cls: "bg-red text-chalk" },
} as const;

/** Last results, newest on the left, the way football tables show form. */
export function FormGuide({ form, size = "md" }: { form: ("W" | "D" | "L")[]; size?: "sm" | "md" }) {
  if (form.length === 0) return <span className="text-xs text-mute">এখনো ম্যাচ নেই</span>;
  const box = size === "sm" ? "h-5 min-w-5 text-[0.65rem]" : "h-6 min-w-6 text-xs";
  return (
    <span className="inline-flex gap-1" aria-label={`শেষ ফল: ${form.map((r) => LOOK[r].label).join(", ")}`}>
      {form.map((r, i) => (
        <span key={i} aria-hidden="true" className={`grid place-items-center rounded-[3px] px-1 font-bold ${box} ${LOOK[r].cls}`}>
          {LOOK[r].short}
        </span>
      ))}
    </span>
  );
}
