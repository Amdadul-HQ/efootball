import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { FormGuide } from "@/components/FormGuide";
import { PlayerCard } from "@/components/PlayerCard";
import { tierOf, type PlayerStats } from "@/lib/players";
import { createClient, getViewer } from "@/lib/supabase/server";

export const metadata = { title: "র‍্যাঙ্কিং" };

export default async function LeaderboardPage() {
  const supabase = await createClient();
  const viewer = await getViewer();
  const { data } = await supabase.rpc("player_stats");
  const players = ((data ?? []) as PlayerStats[]).filter((p) => p.played > 0);
  const [first, second, third] = players;

  return (
    <>
      <h1 className="display text-5xl">র‍্যাঙ্কিং</h1>
      <p className="mt-2 max-w-2xl text-mute">শুধু টুর্নামেন্টের ম্যাচ গোনা হয়। রেটিং সমান হলে বেশি জয়, তারপর গোল ব্যবধান।</p>

      {players.length === 0 ? (
        <p className="card mt-8 text-sm">এখনো কোনো টুর্নামেন্ট ম্যাচ শেষ হয়নি। প্রথম ম্যাচের পরেই টেবিল তৈরি হবে।</p>
      ) : (
        <>
          {/* Podium: second, first, third, with the winner raised. */}
          <ol className="mt-10 flex flex-wrap items-end justify-center gap-6">
            {[
              { p: second, place: 2, lift: "lg:mb-0" },
              { p: first, place: 1, lift: "lg:mb-10" },
              { p: third, place: 3, lift: "lg:mb-0" },
            ]
              .filter((x) => x.p)
              .map(({ p, place, lift }) => (
                <li key={p.player_id} className={`flex flex-col items-center gap-3 ${place === 1 ? "order-first lg:order-none" : ""} ${lift}`}>
                  <Link href={`/players/${encodeURIComponent(p.username)}`} aria-label={`${place} নম্বরে ${p.username}`}>
                    <PlayerCard stats={p} size="sm" />
                  </Link>
                  <span
                    className="digits grid size-11 place-items-center rounded-full text-xl text-ink"
                    style={{ background: place === 1 ? "var(--color-gold)" : place === 2 ? "var(--color-silver)" : "var(--color-bronze)" }}
                  >
                    {place}
                  </span>
                </li>
              ))}
          </ol>

          <div className="board mt-12 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-mute">
                <tr className="border-b border-line">
                  <th className="px-4 py-2 font-medium">#</th>
                  <th className="px-2 py-2 font-medium">প্লেয়ার</th>
                  <th className="hidden px-2 py-2 font-medium sm:table-cell">শেষ ফল</th>
                  {["ম্যাচ", "জ", "ড্র", "হা", "ট্রফি", "রেটিং"].map((h) => (
                    <th key={h} className="px-2 py-2 text-right font-medium last:pr-4">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {players.map((p, i) => {
                  const me = p.player_id === viewer?.id;
                  return (
                    <tr key={p.player_id} className={`border-b border-line last:border-0 ${me ? "bg-yellow/10" : ""}`}>
                      <td className="digits px-4 py-2 text-base text-mute">{i + 1}</td>
                      <td className="max-w-48 px-2 py-2">
                        <Link href={`/players/${encodeURIComponent(p.username)}`} className="flex items-center gap-2 font-semibold hover:underline">
                          <Avatar username={p.username} avatarPath={p.avatar_path} color={tierOf(p.rating).color} size={30} />
                          <span className="truncate">{p.username}</span>
                          {me && <span className="text-xs font-normal text-yellow">আপনি</span>}
                        </Link>
                      </td>
                      <td className="hidden px-2 py-2 sm:table-cell">
                        <FormGuide form={p.form} size="sm" />
                      </td>
                      <td className="digits px-2 py-2 text-right text-base">{p.played}</td>
                      <td className="digits px-2 py-2 text-right text-base">{p.won}</td>
                      <td className="digits px-2 py-2 text-right text-base">{p.drawn}</td>
                      <td className="digits px-2 py-2 text-right text-base">{p.lost}</td>
                      <td className="digits px-2 py-2 text-right text-base">{p.titles}</td>
                      <td className="digits px-2 py-2 pr-4 text-right text-lg text-yellow">{p.rating}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
