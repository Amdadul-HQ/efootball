import Link from "next/link";
import { notFound } from "next/navigation";
import { FormGuide } from "@/components/FormGuide";
import { PlayerCard } from "@/components/PlayerCard";
import { tierOf, type PlayerStats } from "@/lib/players";
import { createClient } from "@/lib/supabase/server";

type Played = {
  id: string;
  player1_id: string;
  score1: number;
  score2: number;
  p1: { username: string } | null;
  p2: { username: string } | null;
  tournament: { id: string; title: string } | null;
};

export async function generateMetadata({ params }: PageProps<"/players/[username]">) {
  return { title: decodeURIComponent((await params).username) };
}

export default async function PlayerPage({ params }: PageProps<"/players/[username]">) {
  const username = decodeURIComponent((await params).username);
  const supabase = await createClient();
  const { data } = await supabase.rpc("player_stats", { p_username: username });
  const stats = (data as PlayerStats[] | null)?.[0];
  if (!stats) notFound();

  const [{ data: matchData }, { data: titleData }] = await Promise.all([
    supabase
      .from("matches")
      .select(
        "id, player1_id, score1, score2, p1:profiles!matches_player1_id_fkey(username), p2:profiles!matches_player2_id_fkey(username), tournament:tournaments!matches_tournament_id_fkey(id, title)",
      )
      .eq("status", "completed")
      .not("player2_id", "is", null)
      .or(`player1_id.eq.${stats.player_id},player2_id.eq.${stats.player_id}`)
      .limit(40),
    supabase.from("tournaments").select("id, title").eq("winner_id", stats.player_id).eq("status", "completed"),
  ]);
  const matches = (matchData ?? []) as unknown as Played[];
  const trophies = (titleData ?? []) as { id: string; title: string }[];
  const tier = tierOf(stats.rating);

  return (
    <div className="grid gap-10 lg:grid-cols-[auto_1fr]">
      <div className="justify-self-center lg:justify-self-start">
        <PlayerCard stats={stats} />
      </div>

      <div>
        <h1 className="display text-5xl">{stats.username}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-mute">
          <span>শেষ ফল</span>
          <FormGuide form={stats.form} />
        </p>

        <dl className="board mt-6 grid grid-cols-3 gap-px overflow-hidden sm:grid-cols-6">
          {[
            ["ম্যাচ", stats.played],
            ["জয়", stats.won],
            ["ড্র", stats.drawn],
            ["হার", stats.lost],
            ["গোল", `${stats.goals_for}:${stats.goals_against}`],
            ["ট্রফি", stats.titles],
          ].map(([label, value]) => (
            <div key={label} className="px-4 py-3 text-center">
              <dd className="digits text-3xl text-yellow">{value}</dd>
              <dt className="text-xs text-mute">{label}</dt>
            </div>
          ))}
        </dl>

        <p className="mt-4 text-sm text-mute">
          রেটিং আসে শুধু টুর্নামেন্টের ম্যাচ থেকে: জয়, ট্রফি আর গোল ব্যবধানে বাড়ে, হারে কমে। ফ্রেন্ডলি গোনা হয় না।
          {tier.next && ` পরের ধাপে যেতে আর ${tier.next - stats.rating} রেটিং দরকার।`}
        </p>

        {trophies.length > 0 && (
          <section className="mt-8">
            <h2 className="display text-2xl">ট্রফি</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {trophies.map((t) => (
                <li key={t.id}>
                  <Link href={`/tournaments/${t.id}`} className="inline-flex items-center gap-2 bg-yellow px-3 py-1.5 text-sm font-semibold text-ink">
                    {t.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8">
          <h2 className="display text-2xl">ম্যাচ</h2>
          {matches.length === 0 ? (
            <p className="card mt-3 text-sm text-mute">এখনো কোনো টুর্নামেন্ট ম্যাচ খেলা হয়নি।</p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {matches.map((m) => {
                const home = m.player1_id === stats.player_id;
                const mine = home ? m.score1 : m.score2;
                const theirs = home ? m.score2 : m.score1;
                const result = mine > theirs ? "W" : mine === theirs ? "D" : "L";
                const rival = home ? m.p2?.username : m.p1?.username;
                return (
                  <li key={m.id}>
                    <Link href={`/matches/${m.id}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-4 py-2.5 hover:bg-chalk/5">
                      <FormGuide form={[result]} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate">বনাম {rival}</span>
                        <span className="block truncate text-xs text-mute">{m.tournament?.title}</span>
                      </span>
                      <span className="digits text-lg">
                        {mine} : {theirs}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
