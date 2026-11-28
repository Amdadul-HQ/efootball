import Link from "next/link";
import { createFriendly, friendlyAction, reportFriendly } from "@/app/actions";
import { Flash, first } from "@/components/Flash";
import { Avatar } from "@/components/Avatar";
import { FormGuide } from "@/components/FormGuide";
import { LiveRefresh } from "@/components/LiveRefresh";
import { tierOf, type PlayerStats } from "@/lib/players";
import { createClient, getViewer } from "@/lib/supabase/server";
import { FRIENDLY_COLUMNS, type Friendly } from "@/lib/types";

const OPEN_FOR_MS = 3 * 60 * 60 * 1000;

function ActionButton(props: { id: string; action: "accept" | "cancel" | "confirm"; label: string; danger?: boolean }) {
  return (
    <form action={friendlyAction}>
      <input type="hidden" name="friendly_id" value={props.id} />
      <button name="do" value={props.action} className={props.danger ? "btn-danger" : "btn"}>
        {props.label}
      </button>
    </form>
  );
}

function ActiveFriendly({ f, me }: { f: Friendly; me: string }) {
  const rival = f.creator_id === me ? f.opponent : f.creator;
  const creatorName = f.creator?.username ?? "?";
  const opponentName = f.opponent?.username ?? "?";

  return (
    <li className="card border-card-yellow/40">
      <p className="font-semibold">
        {creatorName} বনাম {opponentName}
      </p>
      <p className="mt-1 text-sm text-mute">
        প্রতিপক্ষের eFootball User ID: <span className="font-medium text-goal">{rival?.efootball_id ?? "?"}</span>। গেমে এই
        আইডি খুঁজে Friend Match রুমে ডাকুন।
      </p>
      {f.note && <p className="mt-1 text-sm text-mute">শর্ত: {f.note}</p>}

      {f.status === "reported" && (
        <p className="mt-3 text-sm">
          জমা দেওয়া স্কোর: {creatorName} {f.score_creator} : {f.score_opponent} {opponentName}
          <span className="text-mute">
            {f.reported_by === me ? " (প্রতিপক্ষের কনফার্মের অপেক্ষায়)" : " (ঠিক থাকলে কনফার্ম করুন)"}
          </span>
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-end gap-3">
        {f.status === "reported" && f.reported_by !== me && <ActionButton id={f.id} action="confirm" label="স্কোর ঠিক আছে" />}
        <form action={reportFriendly} className="flex items-end gap-2">
          <input type="hidden" name="friendly_id" value={f.id} />
          <div>
            <label className="label" htmlFor={`sc-${f.id}`}>
              {creatorName}
            </label>
            <input id={`sc-${f.id}`} name="score_creator" type="number" min={0} max={99} required className="input w-20" />
          </div>
          <div>
            <label className="label" htmlFor={`so-${f.id}`}>
              {opponentName}
            </label>
            <input id={`so-${f.id}`} name="score_opponent" type="number" min={0} max={99} required className="input w-20" />
          </div>
          <button className="btn-ghost">{f.status === "reported" ? "স্কোর বদলান" : "স্কোর দিন"}</button>
        </form>
        <span className="ml-auto">
          <ActionButton id={f.id} action="cancel" label="বাতিল" danger />
        </span>
      </div>
    </li>
  );
}

export const metadata = { title: "ফ্রেন্ডলি লবি" };

export default async function FriendliesPage({ searchParams }: PageProps<"/friendlies">) {
  const query = await searchParams;
  const supabase = await createClient();
  const viewer = await getViewer();
  const me = viewer?.id ?? "";

  const { data } = await supabase
    .from("friendlies")
    .select(FRIENDLY_COLUMNS)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(80);
  const all = (data ?? []) as unknown as Friendly[];

  const freshAfter = new Date().getTime() - OPEN_FOR_MS;
  const open = all.filter((f) => f.status === "open" && new Date(f.created_at).getTime() > freshAfter);
  const mine = all.filter(
    (f) => (f.status === "matched" || f.status === "reported") && (f.creator_id === me || f.opponent_id === me),
  );
  const recent = all.filter((f) => f.status === "completed").slice(0, 10);
  const myOpen = open.find((f) => f.creator_id === me);

  const { data: statData } = await supabase.rpc("player_stats");
  const statsById = new Map(((statData ?? []) as PlayerStats[]).map((p) => [p.player_id, p]));
  const now = new Date().getTime();
  const waited = (iso: string) => {
    const min = Math.max(1, Math.round((now - new Date(iso).getTime()) / 60000));
    return min < 60 ? `${min} মিনিট ধরে খুঁজছে` : `${Math.floor(min / 60)} ঘণ্টা ধরে খুঁজছে`;
  };
  // Each waiting player gets a fixed spot on the radar, derived from their request id.
  const blips = open.map((f) => {
    const h = [...f.id].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 7);
    const angle = (h % 360) * (Math.PI / 180);
    const dist = 22 + (h % 50);
    return { id: f.id, x: 100 + Math.cos(angle) * dist, y: 100 + Math.sin(angle) * dist, mine: f.creator_id === me };
  });

  return (
    <>
      <LiveRefresh channel="friendlies" watch={[{ table: "friendlies" }]} />
      <h1 className="display text-5xl">ফ্রেন্ডলি লবি</h1>
      <p className="mb-8 mt-2 max-w-2xl text-mute">
        ম্যাচ খুঁজছেন? রিকোয়েস্ট দিন, বা কারও রিকোয়েস্ট নিন। ফ্রেন্ডলির রেজাল্ট কোনো র‍্যাঙ্কিং-এ ধরা হয় না। লবি লাইভ আপডেট হয়।
      </p>
      <Flash error={first(query.error)} />

      {mine.length > 0 && (
        <section className="mb-8">
          <h2 className="display mb-3 text-2xl">আপনার চলমান ম্যাচ</h2>
          <ul className="space-y-3">
            {mine.map((f) => (
              <ActiveFriendly key={f.id} f={f} me={me} />
            ))}
          </ul>
        </section>
      )}

      <section className="card mb-10 grid items-center gap-6 p-6 md:grid-cols-[auto_1fr]">
        <div className="relative mx-auto size-44" aria-hidden="true">
          <svg viewBox="0 0 200 200" className="size-full">
            {[90, 62, 34].map((r) => (
              <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="rgb(244 246 241 / 0.16)" strokeWidth="1.5" />
            ))}
            <line x1="10" y1="100" x2="190" y2="100" stroke="rgb(244 246 241 / 0.1)" />
            <line x1="100" y1="10" x2="100" y2="190" stroke="rgb(244 246 241 / 0.1)" />
            <g className="radar-sweep">
              <path d="M100 100 L100 10 A90 90 0 0 1 177.9 55 Z" fill="url(#sweep)" />
            </g>
            <defs>
              <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0.6">
                <stop offset="0" stopColor="#ffd23f" stopOpacity="0" />
                <stop offset="1" stopColor="#ffd23f" stopOpacity="0.35" />
              </linearGradient>
            </defs>
            {blips.map((b) => (
              <circle key={b.id} cx={b.x} cy={b.y} r={b.mine ? 6 : 4.5} fill={b.mine ? "#f4f6f1" : "#ffd23f"} className="radar-blip" />
            ))}
          </svg>
        </div>
        <div>
          <p className="display text-4xl">
            <span className="digits text-yellow">{open.length}</span> জন ম্যাচ খুঁজছে
          </p>
          <p className="mt-1 text-sm text-mute">রিকোয়েস্ট দিলে রাডারে আপনার বিন্দু জ্বলবে; যে কেউ চাপ দিয়ে ম্যাচ নিতে পারে।</p>
          <div className="mt-4">
            {!viewer ? (
              <Link href="/login" className="btn">
                রিকোয়েস্ট দিতে লগইন করুন
              </Link>
            ) : myOpen ? (
              <p className="text-sm font-semibold text-goal">আপনার রিকোয়েস্ট লবিতে আছে। কেউ নিলে এই পেজেই দেখা যাবে।</p>
            ) : (
              <form action={createFriendly} className="flex flex-wrap gap-3">
                <input
                  name="note"
                  maxLength={140}
                  className="input max-w-md flex-1"
                  aria-label="শর্ত"
                  placeholder="শর্ত (ঐচ্ছিক): যেমন ৮ মিনিট, Team Strength ৩২০০-এর নিচে"
                />
                <button className="btn">ম্যাচ খুঁজুন</button>
              </form>
            )}
          </div>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="display mb-4 text-2xl">খোলা রিকোয়েস্ট</h2>
        {open.length === 0 ? (
          <p className="card text-sm text-mute">এই মুহূর্তে কেউ ম্যাচ খুঁজছে না। প্রথম রিকোয়েস্টটা আপনিই দিন।</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {open.map((f) => {
              const st = statsById.get(f.creator_id);
              const tier = st ? tierOf(st.rating) : null;
              return (
                <li key={f.id} className="card flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    {st && tier && (
                      <span className="relative shrink-0">
                        <Avatar username={st.username} avatarPath={st.avatar_path} color={tier.color} size={52} />
                        <span className="digits absolute -bottom-2 -right-2 grid h-6 min-w-7 place-items-center px-1 text-sm text-ink" style={{ background: tier.color }}>
                          {st.rating}
                        </span>
                      </span>
                    )}
                    <span className="min-w-0">
                      <Link href={`/players/${encodeURIComponent(f.creator?.username ?? "")}`} className="display block truncate text-xl hover:underline">
                        {f.creator?.username ?? "?"}
                      </Link>
                      {st && <FormGuide form={st.form} size="sm" />}
                    </span>
                  </div>
                  <p className="min-h-10 text-sm text-mute">{f.note || "কোনো শর্ত নেই"}</p>
                  <div className="mt-auto flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-xs text-mute">
                      <span className="live-dot" />
                      {waited(f.created_at)}
                    </span>
                    {f.creator_id === me ? (
                      <ActionButton id={f.id} action="cancel" label="বাতিল" danger />
                    ) : viewer ? (
                      <ActionButton id={f.id} action="accept" label="ম্যাচ নিন" />
                    ) : (
                      <Link href="/login" className="btn-ghost">
                        লগইন করে নিন
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {recent.length > 0 && (
        <section>
          <h2 className="display mb-3 text-2xl">সাম্প্রতিক ফ্রেন্ডলি</h2>
          <ul className="board space-y-1 px-4 py-2 text-sm">
            {recent.map((f) => (
              <li key={f.id} className="flex justify-between gap-3 border-b border-line py-2 last:border-0">
                <span className="truncate">
                  {f.creator?.username ?? "?"} বনাম {f.opponent?.username ?? "?"}
                </span>
                <span className="digits text-base text-yellow">
                  {f.score_creator} : {f.score_opponent}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
