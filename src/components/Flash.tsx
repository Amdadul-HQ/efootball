export function Flash({ error, notice }: { error?: string; notice?: string }) {
  if (!error && !notice) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={`card mb-5 border-l-[6px] px-4 py-3 text-sm font-medium ${
        error ? "border-red text-card-red" : "border-yellow text-goal"
      }`}
    >
      {error ?? notice}
    </p>
  );
}

export function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
