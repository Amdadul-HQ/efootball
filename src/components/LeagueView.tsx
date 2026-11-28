import Link from "next/link";
import type { Match, Standing } from "@/lib/types";

export function LeagueView({ standings, matches }: { standings: Standing[]; matches: Match[] }) {
  const matchdays = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);

  return (
    <>
      <section className="mt-8">
        <h2 className="display mb-1 text-3xl">পয়েন্ট টেবিল</h2>
        <p className="mb-4 text-xs text-mute">জয় ৩, ড্র ১ পয়েন্ট। সমান হলে গোল ব্যবধান, তারপর গোল সংখ্যা। লাইভ আপডেট হয়।</p>
        <div className="board overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-mute">
              <tr className="border-b border-line">
                <th className="px-4 py-2 font-medium">#</th>
                <th className="px-2 py-2 font-medium">প্লেয়ার</th>
                {["ম্যাচ", "জয়", "ড্র", "হার", "গোল", "ব্যবধান", "পয়েন্ট"].map((h) => (
                  <th key={h} className="px-2 py-2 text-right font-medium last:pr-4">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {standings.map((s, i) => {
                const diff = s.goals_for - s.goals_against;
                return (
                  <tr key={s.player_id} className="border-b border-line last:border-0">
                    <td className={`px-4 py-2 ${i === 0 ? "font-semibold text-goal" : "text-mute"}`}>{i + 1}</td>
                    <td className="max-w-40 truncate px-2 py-2 font-medium">
                      <Link href={`/players/${encodeURIComponent(s.username)}`} className="hover:underline">
                        {s.username}
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-right">{s.played}</td>
                    <td className="px-2 py-2 text-right">{s.won}</td>
                    <td className="px-2 py-2 text-right">{s.drawn}</td>
                    <td className="px-2 py-2 text-right">{s.lost}</td>
                    <td className="px-2 py-2 text-right">
                      {s.goals_for}:{s.goals_against}
                    </td>
                    <td className="px-2 py-2 text-right">{diff > 0 ? `+${diff}` : diff}</td>
                    <td className="digits px-2 py-2 pr-4 text-right text-lg text-yellow">{s.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="display mb-1 text-3xl">ম্যাচ</h2>
        <p className="mb-4 text-xs text-mute">হলুদ = খেলা বাকি, লাল = dispute। ম্যাচে ক্লিক করে রেজাল্ট দিন।</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {matchdays.map((day) => (
            <div key={day}>
              <h3 className="display mb-2 text-lg">ম্যাচ ডে {day}</h3>
              <ul className="space-y-2">
                {matches
                  .filter((m) => m.round === day)
                  .sort((a, b) => a.position - b.position)
                  .map((m) => (
                    <li key={m.id}>
                      <Link
                        href={`/matches/${m.id}`}
                        className={`paper grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded border-l-[6px] px-3 py-2 text-sm shadow-[0_2px_0_rgb(0_0_0/0.18)] hover:translate-x-0.5 ${
                          m.status === "disputed" ? "border-red" : m.status === "ready" ? "border-yellow" : "border-transparent"
                        }`}
                      >
                        <span className={`truncate text-right ${m.winner_id === m.player1_id ? "font-semibold text-goal" : ""}`}>
                          {m.p1?.username ?? "?"}
                        </span>
                        <span className="digits text-base text-mute">
                          {m.status === "completed" ? `${m.score1} : ${m.score2}` : "বনাম"}
                        </span>
                        <span className={`truncate ${m.winner_id === m.player2_id ? "font-semibold text-goal" : ""}`}>
                          {m.p2?.username ?? "?"}
                        </span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
