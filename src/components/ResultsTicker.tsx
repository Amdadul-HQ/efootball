import { createClient } from "@/lib/supabase/server";

type Row = { id: string; score1: number; score2: number; p1: { username: string } | null; p2: { username: string } | null; tournament: { title: string } | null };

/** Stadium-style strip of the latest confirmed results. Pauses on hover or focus. */
export async function ResultsTicker() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("matches")
    .select(
      "id, score1, score2, p1:profiles!matches_player1_id_fkey(username), p2:profiles!matches_player2_id_fkey(username), tournament:tournaments!matches_tournament_id_fkey(title)",
    )
    .eq("status", "completed")
    .not("player2_id", "is", null)
    .limit(12);
  const rows = (data ?? []) as unknown as Row[];
  if (rows.length === 0) return null;

  const items = rows.map((r) => (
    <span key={r.id} className="flex shrink-0 items-baseline gap-2 px-5">
      <span>{r.p1?.username}</span>
      <span className="digits text-lg text-yellow">
        {r.score1} : {r.score2}
      </span>
      <span>{r.p2?.username}</span>
      <span className="text-xs text-mute">{r.tournament?.title}</span>
    </span>
  ));

  return (
    <section aria-label="সাম্প্রতিক রেজাল্ট" className="ticker board overflow-hidden py-2.5 text-sm" tabIndex={0}>
      <div className="ticker-track flex w-max">
        <div className="flex">{items}</div>
        <div className="flex" aria-hidden="true">
          {items}
        </div>
      </div>
    </section>
  );
}
