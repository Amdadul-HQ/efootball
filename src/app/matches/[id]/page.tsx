import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveMatch } from "@/app/actions";
import { CopyButton } from "@/components/CopyButton";
import { Flash, first } from "@/components/Flash";
import { LiveRefresh } from "@/components/LiveRefresh";
import { ReportForm } from "@/components/ReportForm";
import { ScreenshotCheck } from "@/components/ScreenshotCheck";
import { screenshotUrl } from "@/lib/supabase/config";
import { createClient, getViewer } from "@/lib/supabase/server";
import { tierOf, type PlayerStats } from "@/lib/players";
import { MATCH_COLUMNS, roundName, type Match } from "@/lib/types";

type Report = {
  id: string;
  reporter_id: string;
  score1: number;
  score2: number;
  screenshot_path: string;
  reporter: { username: string } | null;
};

const STATUS_TEXT: Record<Match["status"], string> = {
  pending: "আগের রাউন্ড শেষ হওয়ার অপেক্ষায়",
  ready: "খেলা বাকি",
  disputed: "Dispute: দুজনের রেজাল্ট মেলেনি",
  completed: "শেষ",
};

export default async function MatchPage({ params, searchParams }: PageProps<"/matches/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const viewer = await getViewer();

  const { data: mData } = await supabase.from("matches").select(MATCH_COLUMNS).eq("id", id).maybeSingle();
  if (!mData) notFound();
  const m = mData as unknown as Match;

  const [{ data: t }, { data: reportData }, { data: statData }, { data: roundData }] = await Promise.all([
    supabase.from("tournaments").select("id, title, host_id, format").eq("id", m.tournament_id).maybeSingle(),
    supabase
      .from("match_reports")
      .select("id, reporter_id, score1, score2, screenshot_path, reporter:profiles!match_reports_reporter_id_fkey(username)")
      .eq("match_id", id)
      .order("created_at"),
    supabase.rpc("player_stats"),
    supabase.from("matches").select("round").eq("tournament_id", m.tournament_id).order("round", { ascending: false }).limit(1),
  ]);
  const statsById = new Map(((statData ?? []) as PlayerStats[]).map((p) => [p.player_id, p]));
  const lastRound = (roundData as { round: number }[] | null)?.[0]?.round ?? m.round;
  if (!t) notFound();
  const reports = (reportData ?? []) as unknown as Report[];

  const open = m.status === "ready" || m.status === "disputed";
  const isPlayer = !!viewer && (viewer.id === m.player1_id || viewer.id === m.player2_id);
  const canResolve = !!viewer && open && (viewer.role === "admin" || (viewer.id === t.host_id && !isPlayer));
  const name1 = m.p1?.username ?? "অপেক্ষায়";
  const name2 = m.p2?.username ?? "অপেক্ষায়";

  return (
    <div className="mx-auto max-w-2xl">
      <LiveRefresh channel={`match-${id}`} watch={[{ table: "matches", filter: `id=eq.${id}` }]} />
      <Link href={`/tournaments/${t.id}`} className="text-sm font-semibold underline underline-offset-4 hover:no-underline">
        {t.title}-এ ফিরে যান
      </Link>
      <Flash error={first(query.error)} />

      {/* Broadcast score bug: tournament tab on top, two sides, LED score in the middle. */}
      <section className="mt-3">
        <p className="flex w-fit items-center gap-3 bg-chalk px-3 py-1 text-xs font-bold text-ink">
          <span>{t.title}</span>
          <span className="text-[#4a5f54]">{t.format === "league" ? `ম্যাচ ডে ${m.round}` : roundName(m.round, lastRound)}</span>
        </p>
        <div className="board grid grid-cols-[1fr_auto_1fr] items-stretch overflow-hidden rounded-none rounded-b-md rounded-tr-md">
          {[
            { id: m.player1_id, name: name1, gameId: m.p1?.efootball_id, score: m.score1, align: "items-end text-right" },
            { id: m.player2_id, name: name2, gameId: m.p2?.efootball_id, score: m.score2, align: "items-start text-left" },
          ].map((side, i) => {
            const st = side.id ? statsById.get(side.id) : undefined;
            const tier = st ? tierOf(st.rating) : null;
            const won = m.status === "completed" && !!m.winner_id && m.winner_id === side.id;
            const block = (
              <div key={i} className={`flex min-w-0 flex-col justify-center gap-1 px-3 py-5 sm:px-6 ${side.align} ${i === 1 ? "order-3" : ""}`}>
                <span className={`flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 ${i === 0 ? "flex-row-reverse" : ""}`}>
                  {st && tier && (
                    <span className="digits grid h-7 min-w-8 place-items-center px-1 text-base text-ink" style={{ background: tier.color }}>
                      {st.rating}
                    </span>
                  )}
                  {side.id ? (
                    <Link href={`/players/${encodeURIComponent(side.name)}`} className={`display max-w-full truncate text-lg hover:underline sm:text-2xl ${won ? "text-yellow" : ""}`}>
                      {side.name}
                    </Link>
                  ) : (
                    <span className="display text-2xl text-mute">{side.name}</span>
                  )}
                </span>
                {side.gameId && (
                  <span className={`flex items-center gap-2 text-xs text-mute ${i === 0 ? "flex-row-reverse" : ""}`}>
                    <span className="hidden sm:inline">{side.gameId}</span>
                    {open && <CopyButton value={side.gameId} label="ID কপি" />}
                  </span>
                )}
              </div>
            );
            return block;
          })}
          <div className="order-2 flex flex-col items-center justify-center bg-black px-3 sm:px-8">
            <p className="digits text-5xl leading-none text-yellow sm:text-7xl">
              {m.score1 ?? "–"}
              <span className="px-1 text-chalk/40">:</span>
              {m.score2 ?? "–"}
            </p>
            <p className={`mt-2 flex items-center gap-1.5 text-xs font-semibold ${m.status === "disputed" ? "text-card-red" : m.status === "ready" ? "text-yellow" : "text-mute"}`}>
              {m.status === "ready" && <span className="live-dot" />}
              {STATUS_TEXT[m.status]}
            </p>
          </div>
        </div>
        {open && isPlayer && (
          <ol className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
            {["প্রতিপক্ষের ID কপি করে গেমে Friend হিসেবে যোগ করুন", "Friend Match রুমে টুর্নামেন্টের নিয়মে খেলুন", "ম্যাচ শেষের স্ক্রিনশট সহ নিচে রেজাল্ট দিন"].map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="digits grid size-7 shrink-0 place-items-center rounded-full border-2 border-chalk text-sm">{i + 1}</span>
                <span className="text-mute">{step}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {open && isPlayer && viewer && (
        <section className="card mt-6">
          <h2 className="display mb-3 text-2xl">রেজাল্ট জমা দিন</h2>
          <ReportForm matchId={m.id} userId={viewer.id} name1={name1} name2={name2} allowDraw={t.format === "league"} />
        </section>
      )}

      {reports.length > 0 && (
        <section className="card mt-6">
          <h2 className="display mb-3 text-2xl">জমা দেওয়া রেজাল্ট ও প্রমাণ</h2>
          <ul className="space-y-3 text-sm">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{r.reporter?.username ?? "?"}</span> বলছে{" "}
                  <span className="tabular-nums">
                    {r.score1} : {r.score2}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <a
                    href={screenshotUrl(r.screenshot_path)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-goal underline underline-offset-4"
                  >
                    স্ক্রিনশট দেখুন
                  </a>
                  <ScreenshotCheck url={screenshotUrl(r.screenshot_path)} claimed={[r.score1, r.score2]} auto={canResolve} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canResolve && (
        <section className="card mt-6 border-card-yellow/40">
          <h2 className="font-semibold">সিদ্ধান্ত দিন</h2>
          <p className="mb-3 mt-1 text-xs text-mute">
            স্ক্রিনশট দেখে ফাইনাল স্কোর বসান। এই সিদ্ধান্ত বদলানো যাবে না এবং লগে রেকর্ড থাকবে।
          </p>
          <form action={resolveMatch} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="match_id" value={m.id} />
            <div>
              <label className="label" htmlFor="score1">
                {name1}
              </label>
              <input id="score1" name="score1" type="number" min={0} max={99} required className="input w-24" />
            </div>
            <div>
              <label className="label" htmlFor="score2">
                {name2}
              </label>
              <input id="score2" name="score2" type="number" min={0} max={99} required className="input w-24" />
            </div>
            <button className="btn">ফাইনাল করুন</button>
          </form>
        </section>
      )}
    </div>
  );
}
