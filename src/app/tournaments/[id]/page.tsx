import { notFound } from "next/navigation";
import Link from "next/link";
import { confirmRegistration, joinTournament, startTournament } from "@/app/actions";
import { Bracket } from "@/components/Bracket";
import { LeagueView } from "@/components/LeagueView";
import { Flash, first } from "@/components/Flash";
import { LiveRefresh } from "@/components/LiveRefresh";
import { TournamentChat, type ChatEvent, type ChatMessage } from "@/components/TournamentChat";
import { createClient, getViewer } from "@/lib/supabase/server";
import {
  FORMAT_LABEL,
  MATCH_COLUMNS,
  STATUS_LABEL,
  TOURNAMENT_COLUMNS,
  formatDate,
  type Match,
  type Standing,
  type Tournament,
} from "@/lib/types";

type Registration = {
  id: string;
  player_id: string;
  status: "pending" | "confirmed" | "rejected";
  player: { username: string } | null;
};
type PendingPayment = { id: string; username: string; efootball_id: string | null; payment_ref: string | null };

export default async function TournamentPage({ params, searchParams }: PageProps<"/tournaments/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const viewer = await getViewer();

  const { data: tData } = await supabase.from("tournaments").select(TOURNAMENT_COLUMNS).eq("id", id).maybeSingle();
  if (!tData) notFound();
  const t = tData as unknown as Tournament;

  const [{ data: regData }, { data: matchData }] = await Promise.all([
    supabase
      .from("registrations")
      .select("id, player_id, status, player:profiles!registrations_player_id_fkey(username)")
      .eq("tournament_id", id)
      .neq("status", "rejected")
      .order("created_at"),
    supabase.from("matches").select(MATCH_COLUMNS).eq("tournament_id", id),
  ]);
  const registrations = (regData ?? []) as unknown as Registration[];
  const matches = (matchData ?? []) as unknown as Match[];

  const canManage = !!viewer && (viewer.id === t.host_id || viewer.role === "admin");
  const myRegistration = registrations.find((r) => r.player_id === viewer?.id);
  const confirmed = registrations.filter((r) => r.status === "confirmed");
  const winner = registrations.find((r) => r.player_id === t.winner_id);

  let pendingPayments: PendingPayment[] = [];
  if (canManage && t.status === "approved" && t.entry_fee > 0) {
    const { data } = await supabase.rpc("pending_registrations", { p_tournament: id });
    pendingPayments = (data ?? []) as PendingPayment[];
  }

  // Chat is for people in the tournament; the database decides who may read and who may still post.
  const inTournament = canManage || myRegistration?.status === "confirmed";
  let chat: ChatMessage[] = [];
  let chatEvents: ChatEvent[] = [];
  let canPost = false;
  const showChat = !!viewer && inTournament && t.status !== "pending" && t.status !== "rejected";
  if (showChat) {
    const [{ data: recent }, { data: allowed }, { data: log }] = await Promise.all([
      supabase
        .from("tournament_messages")
        .select("id, sender_id, body, created_at")
        .eq("tournament_id", id)
        .order("created_at", { ascending: false })
        .limit(80),
      supabase.rpc("can_chat", { p_tournament: id }),
      supabase
        .from("audit_log")
        .select("id, action, match_id, detail, created_at")
        .eq("tournament_id", id)
        .in("action", ["tournament_started", "match_confirmed_by_players", "match_resolved_by_official", "match_disputed"])
        .order("created_at"),
    ]);
    chat = ((recent ?? []) as ChatMessage[]).reverse();
    canPost = allowed === true;

    // Results, disputes and kick-off join the feed as scoreboard strips.
    type LogRow = { id: number; action: string; match_id: string | null; detail: { score1?: number; score2?: number }; created_at: string };
    chatEvents = ((log ?? []) as LogRow[]).flatMap((row): ChatEvent[] => {
      if (row.action === "tournament_started") {
        return [{ id: `e${row.id}`, at: row.created_at, kind: "kickoff", text: "কিক-অফ! টুর্নামেন্ট শুরু হয়েছে" }];
      }
      const m = matches.find((x) => x.id === row.match_id);
      if (!m) return [];
      const pair = `${m.p1?.username ?? "?"} বনাম ${m.p2?.username ?? "?"}`;
      if (row.action === "match_disputed") {
        return [{ id: `e${row.id}`, at: row.created_at, kind: "dispute", text: `${pair}: দুজনের রেজাল্ট মেলেনি` }];
      }
      const out = t.format === "knockout" && m.winner_id ? (m.winner_id === m.player1_id ? m.p2?.username : m.p1?.username) : null;
      return [
        {
          id: `e${row.id}`,
          at: row.created_at,
          kind: "result",
          score: `${row.detail.score1} : ${row.detail.score2}`,
          text: out ? `${pair}, ${out} বাদ পড়ল` : pair,
        },
      ];
    });
  }
  const chatPlayers = confirmed.map((r, i) => ({ id: r.player_id, name: r.player?.username ?? "প্লেয়ার", number: i + 1 }));
  const myNext = matches.find(
    (m) => (m.status === "ready" || m.status === "disputed") && viewer && (m.player1_id === viewer.id || m.player2_id === viewer.id),
  );

  let standings: Standing[] = [];
  if (t.format === "league" && matches.length > 0) {
    const { data } = await supabase.rpc("league_standings", { p_tournament: id });
    standings = (data ?? []) as Standing[];
  }

  return (
    <>
      <LiveRefresh
        channel={`tournament-${id}`}
        watch={[
          { table: "matches", filter: `tournament_id=eq.${id}` },
          { table: "tournaments", filter: `id=eq.${id}` },
        ]}
      />
      <Flash error={first(query.error)} />

      <header className="ticket mb-6 [--stub:9rem]">
        <div className="min-w-0 p-5 sm:p-6">
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            {t.status === "ongoing" && <span className="live-dot" />}
            <span className={t.status === "ongoing" ? "text-red" : "text-mute"}>{STATUS_LABEL[t.status]}</span>
            {t.is_official && <span className="rounded-sm bg-yellow px-1.5 py-0.5 text-ink">অফিসিয়াল</span>}
          </p>
          <h1 className="display mt-2 text-[clamp(2rem,5vw,3.2rem)]">{t.title}</h1>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-mute">শুরু</dt>
            <dd>{formatDate(t.starts_at)}</dd>
            <dt className="text-mute">হোস্ট</dt>
            <dd>{t.host?.username ?? "?"}</dd>
            {t.prize && (
              <>
                <dt className="text-mute">প্রাইজ</dt>
                <dd>{t.prize}</dd>
              </>
            )}
          </dl>
        </div>
        <div className="ticket-stub flex flex-col items-center justify-center gap-1 p-3 text-center">
          <span className="text-xs text-mute">{FORMAT_LABEL[t.format]}</span>
          <span className="display text-4xl text-goal">{t.entry_fee === 0 ? "ফ্রি" : `৳${t.entry_fee}`}</span>
          <span className="text-xs text-mute">{t.entry_fee === 0 ? "এন্ট্রি" : "এন্ট্রি ফি"}</span>
          <span className="digits mt-2 text-xl">
            {registrations.length}/{t.max_players}
          </span>
          <span className="text-xs text-mute">জন</span>
        </div>
      </header>

      {t.status === "pending" && (
        <p className="card mb-6 text-sm text-card-yellow">
          সাইট ওনারের রিভিউ চলছে। approve না হওয়া পর্যন্ত এটা শুধু আপনি দেখতে পাচ্ছেন।
        </p>
      )}
      {t.status === "rejected" && (
        <p className="card mb-6 text-sm text-card-red">
          এই টুর্নামেন্ট approve হয়নি।{t.review_note ? ` কারণ: ${t.review_note}` : ""}
        </p>
      )}
      {t.status === "completed" && (
        <p className="board mb-6 flex flex-wrap items-baseline gap-3 px-5 py-4">
          <span className="text-sm text-mute">চ্যাম্পিয়ন</span>
          <span className="display text-3xl text-yellow">{winner?.player?.username ?? "?"}</span>
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        <section className="card md:col-span-2">
          <h2 className="mb-2 font-semibold">নিয়ম ও বিবরণ</h2>
          <p className="whitespace-pre-wrap text-sm text-mute">{t.description || "হোস্ট কোনো বিবরণ দেয়নি।"}</p>
          {t.prize && <p className="mt-4 text-sm">প্রাইজ: {t.prize}</p>}
        </section>

        <section className="card">
          <h2 className="mb-3 font-semibold">প্লেয়ার</h2>
          {registrations.length === 0 ? (
            <p className="text-sm text-mute">এখনো কেউ জয়েন করেনি।</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {registrations.map((r) => (
                <li key={r.id} className="flex justify-between gap-2">
                  <span className="truncate">{r.player?.username ?? "?"}</span>
                  {r.status === "pending" && <span className="text-xs text-card-yellow">পেমেন্ট যাচাই বাকি</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {t.status === "approved" && (
        <section className="card mt-6">
          <h2 className="mb-3 font-semibold">জয়েন</h2>
          {!viewer ? (
            <Link href="/login" className="btn">
              জয়েন করতে লগইন করুন
            </Link>
          ) : myRegistration ? (
            <p className="text-sm text-goal">
              {myRegistration.status === "confirmed"
                ? "আপনি জয়েন করেছেন। টুর্নামেন্ট শুরু হলে ম্যাচগুলো এখানে দেখা যাবে।"
                : "আপনার পেমেন্ট হোস্টের যাচাইয়ের অপেক্ষায় আছে।"}
            </p>
          ) : (
            <form action={joinTournament} className="space-y-3">
              <input type="hidden" name="tournament_id" value={t.id} />
              {t.entry_fee > 0 && (
                <>
                  <p className="text-sm">
                    ৳{t.entry_fee} পাঠান এই নম্বরে: <span className="font-semibold text-goal">{t.payment_info}</span>
                  </p>
                  <p className="text-xs text-mute">
                    টাকা সরাসরি হোস্টের কাছে যায়, সাইট কোনো টাকা রাখে না। পাঠানোর পর ট্রানজ্যাকশন আইডি দিন।
                  </p>
                  <input name="payment_ref" className="input max-w-sm" required placeholder="ট্রানজ্যাকশন আইডি (TrxID)" />
                </>
              )}
              <button className="btn">জয়েন করুন</button>
            </form>
          )}
        </section>
      )}

      {canManage && t.status === "approved" && (
        <section className="card mt-6 border-card-yellow/40">
          <h2 className="mb-3 font-semibold">হোস্ট কন্ট্রোল</h2>
          {pendingPayments.length > 0 && (
            <ul className="mb-4 space-y-3">
              {pendingPayments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 text-sm">
                  <span>
                    <span className="font-medium">{p.username}</span>
                    <span className="text-mute"> · TrxID {p.payment_ref}</span>
                  </span>
                  <form action={confirmRegistration} className="ml-auto flex gap-2">
                    <input type="hidden" name="tournament_id" value={t.id} />
                    <input type="hidden" name="registration_id" value={p.id} />
                    <button name="ok" value="yes" className="btn">
                      টাকা পেয়েছি
                    </button>
                    <button name="ok" value="no" className="btn-danger">
                      পাইনি
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={startTournament} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="tournament_id" value={t.id} />
            <button className="btn" disabled={confirmed.length < 2}>
              টুর্নামেন্ট শুরু করুন ({confirmed.length} জন)
            </button>
            <span className="text-xs text-mute">
              শুরু করলে {t.format === "league" ? "ফিক্সচার" : "ব্র্যাকেট"} র‍্যান্ডমভাবে তৈরি হবে, নতুন কেউ জয়েন করতে পারবে না, আর যাচাই-বাকি পেমেন্ট বাতিল হবে।
            </span>
          </form>
        </section>
      )}

      {matches.length > 0 && t.format === "league" && <LeagueView standings={standings} matches={matches} />}

      {matches.length > 0 && t.format === "knockout" && (
        <section className="mt-8">
          <h2 className="display mb-1 text-3xl">ব্র্যাকেট</h2>
          <p className="mb-4 text-xs text-mute">লাইভ আপডেট হয়। হলুদ = খেলা বাকি, লাল = dispute। ম্যাচে ক্লিক করে রেজাল্ট দিন।</p>
          <Bracket matches={matches} />
        </section>
      )}
      {showChat && viewer && (
        <TournamentChat
          tournamentId={t.id}
          me={{ id: viewer.id, name: viewer.username }}
          hostId={t.host_id}
          hostName={t.host?.username ?? "হোস্ট"}
          players={chatPlayers}
          initial={chat}
          events={chatEvents}
          canPost={canPost}
          closed={canPost ? null : t.status === "completed" ? "finished" : "eliminated"}
          nextMatch={
            myNext
              ? { id: myNext.id, opponent: (myNext.player1_id === viewer.id ? myNext.p2?.username : myNext.p1?.username) ?? "?" }
              : null
          }
        />
      )}
    </>
  );
}
