"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Ball } from "@/components/Ball";
import { createClient } from "@/lib/supabase/client";

export type ChatMessage = { id: string; sender_id: string; body: string; created_at: string };
export type ChatEvent = { id: string; at: string; kind: "kickoff" | "result" | "dispute"; text: string; score?: string };
export type ChatPlayer = { id: string; name: string; number: number };

const QUICK_CALLS = ["আমি রেডি", "রুম খুলেছি", "৫ মিনিট লাগবে", "স্ক্রিনশট দিয়েছি", "GG"];
const clock = new Intl.DateTimeFormat("bn-BD", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" });

type Item = { key: string; at: string } & ({ message: ChatMessage } | { event: ChatEvent });

/**
 * The tournament's touchline feed. Not a messenger: every player carries a shirt
 * number, results and kick-off drop into the feed as scoreboard strips, and the
 * host's announcements arrive on a yellow card.
 */
export function TournamentChat(props: {
  tournamentId: string;
  me: { id: string; name: string };
  hostId: string;
  hostName: string;
  players: ChatPlayer[];
  initial: ChatMessage[];
  events: ChatEvent[];
  canPost: boolean;
  closed: "eliminated" | "finished" | null;
  nextMatch: { id: string; opponent: string } | null;
}) {
  const [messages, setMessages] = useState(props.initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [kicking, setKicking] = useState(false);
  const [online, setOnline] = useState<string[]>([]);
  const [typing, setTyping] = useState<string[]>([]);
  const [unseen, setUnseen] = useState(0);
  const [live, setLive] = useState(false);

  const feedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);
  // Only items that arrive after the page loaded get an entrance animation.
  const [seenAtMount] = useState(() => new Set([...props.initial.map((m) => m.id), ...props.events.map((e) => e.id)]));
  const lastTyped = useRef(0);
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const byId = useMemo(() => new Map(props.players.map((p) => [p.id, p])), [props.players]);

  const items = useMemo<Item[]>(() => {
    const all: Item[] = [
      ...messages.map((message) => ({ key: message.id, at: message.created_at, message })),
      ...props.events.map((event) => ({ key: event.id, at: event.at, event })),
    ];
    return all.sort((a, b) => a.at.localeCompare(b.at));
  }, [messages, props.events]);

  // One channel carries new messages, who is here, and who is typing.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const timers = typingTimers.current;

    // The chat is private, so the realtime socket must carry the user's token before it joins.
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      await supabase.realtime.setAuth(data.session?.access_token ?? null);
      if (cancelled) return;

      const channel = supabase.channel(`chat-${props.tournamentId}`, { config: { presence: { key: props.me.id } } });
      channelRef.current = channel;
      channel
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "tournament_messages", filter: `tournament_id=eq.${props.tournamentId}` },
          (payload) => {
            const incoming = payload.new as ChatMessage;
            setMessages((list) => (list.some((m) => m.id === incoming.id) ? list : [...list, incoming]));
            const feed = feedRef.current;
            const atBottom = !feed || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
            if (!atBottom && incoming.sender_id !== props.me.id) setUnseen((n) => n + 1);
          },
        )
        .on("presence", { event: "sync" }, () => {
          const state = channel.presenceState<{ name: string }>();
          setOnline(Object.values(state).map((entries) => entries[0]?.name).filter(Boolean));
        })
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          const name = String(payload?.name ?? "");
          if (!name || name === props.me.name) return;
          setTyping((list) => (list.includes(name) ? list : [...list, name]));
          clearTimeout(timers.get(name));
          timers.set(
            name,
            setTimeout(() => setTyping((list) => list.filter((n) => n !== name)), 2600),
          );
        })
        .subscribe((status) => {
          setLive(status === "SUBSCRIBED");
          if (status === "SUBSCRIBED") channel.track({ name: props.me.name });
        });
    });

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      if (channelRef.current) supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    };
  }, [props.tournamentId, props.me.id, props.me.name]);

  // Follow the feed while the reader is at the bottom; otherwise leave them where they are.
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 160;
    if (nearBottom) feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
  }, [items.length]);
  useEffect(() => {
    const feed = feedRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, []);

  const toBottom = () => {
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: "smooth" });
    setUnseen(0);
  };

  async function send(text: string) {
    const body = text.trim();
    if (!body) return;
    setError("");
    setKicking(true);
    setTimeout(() => setKicking(false), 520);
    const supabase = createClient();
    const { data, error: failure } = await supabase
      .from("tournament_messages")
      .insert({ tournament_id: props.tournamentId, sender_id: props.me.id, body })
      .select("id, sender_id, body, created_at")
      .single();
    if (failure || !data) {
      setError("বার্তা যায়নি। আপনি বাদ পড়ে থাকলে বা টুর্নামেন্ট শেষ হলে আর লেখা যায় না।");
      return;
    }
    setMessages((list) => (list.some((m) => m.id === data.id) ? list : [...list, data as ChatMessage]));
    setDraft("");
    requestAnimationFrame(toBottom);
  }

  function onType(value: string) {
    setDraft(value);
    const now = performance.now();
    if (now - lastTyped.current > 1500 && channelRef.current) {
      lastTyped.current = now;
      channelRef.current.send({ type: "broadcast", event: "typing", payload: { name: props.me.name } });
    }
  }

  function mention(name: string) {
    if (!props.canPost) return;
    setDraft((d) => (d.includes(`@${name}`) ? d : `${d}${d && !d.endsWith(" ") ? " " : ""}@${name} `));
    inputRef.current?.focus();
  }

  const fresh = (key: string) => !seenAtMount.has(key);

  return (
    <section className="board mt-6 overflow-hidden" aria-label="টুর্নামেন্ট চ্যাট">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="display text-2xl">টাচলাইন</h2>
          <p className="text-xs text-mute">শুধু এই টুর্নামেন্টের প্লেয়ার, হোস্ট আর সাইট ওনার দেখতে পায়।</p>
        </div>
        <p className="flex items-center gap-2 text-sm" title={online.join(", ")}>
          {live ? (
            <>
              <span className="live-dot" />
              <span>
                মাঠে আছে <span className="digits text-yellow">{online.length}</span> জন
              </span>
            </>
          ) : (
            <span className="text-mute">সংযোগ হচ্ছে</span>
          )}
        </p>
      </header>

      {props.nextMatch && (
        <Link
          href={`/matches/${props.nextMatch.id}`}
          className="flex items-center justify-between gap-3 border-b border-line bg-yellow px-4 py-2 text-sm font-semibold text-ink"
        >
          <span>আপনার পরের ম্যাচ: {props.nextMatch.opponent}-এর সাথে</span>
          <span className="underline underline-offset-4">ম্যাচ পেজে যান</span>
        </Link>
      )}

      <div className="relative">
        <div ref={feedRef} className="touchline-feed max-h-[26rem] overflow-y-auto px-4 py-4" tabIndex={0} onScroll={(e) => {
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) setUnseen(0);
        }}>
          {items.length === 0 && <p className="pl-12 text-sm text-mute">এখনো কেউ কিছু বলেনি। প্রথম ডাকটা আপনি দিন।</p>}
          <ol className="space-y-3">
            {items.map((item) => {
              if ("event" in item) {
                const e = item.event;
                return (
                  <li key={item.key} className={`relative pl-12 ${fresh(item.key) ? "flap-in" : ""}`}>
                    <span className="absolute left-[0.95rem] top-1/2 size-2.5 -translate-y-1/2 rotate-45 bg-chalk" aria-hidden="true" />
                    <p
                      className={`flex flex-wrap items-baseline gap-x-3 rounded-sm px-3 py-1.5 text-sm ${
                        e.kind === "dispute" ? "bg-red text-chalk" : "bg-chalk text-ink"
                      }`}
                    >
                      {e.score && <span className="digits text-lg">{e.score}</span>}
                      <span className="font-semibold">{e.text}</span>
                      <span className="ml-auto text-xs opacity-70">{clock.format(new Date(e.at))}</span>
                    </p>
                  </li>
                );
              }

              const m = item.message;
              const mine = m.sender_id === props.me.id;
              const fromHost = m.sender_id === props.hostId;
              const player = byId.get(m.sender_id);
              const name = player?.name ?? (fromHost ? props.hostName : "প্লেয়ার");
              const calledMe = !mine && m.body.includes(`@${props.me.name}`);
              return (
                <li key={item.key} className={`relative pl-12 ${fresh(item.key) ? "pass-in" : ""}`}>
                  <span
                    aria-hidden="true"
                    className={`digits absolute left-0 top-0 grid size-9 place-items-center rounded-full text-sm ${
                      fromHost ? "bg-yellow text-ink" : mine ? "bg-chalk text-ink" : "bg-black shadow-[inset_0_0_0_2px_var(--color-chalk)]"
                    }`}
                  >
                    {fromHost ? "হো" : (player?.number ?? "?")}
                  </span>
                  <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-mute">
                    <button type="button" onClick={() => mention(name)} className="font-semibold text-chalk hover:underline">
                      {mine ? "আপনি" : name}
                    </button>
                    {fromHost && <span>হোস্টের ঘোষণা</span>}
                    <span>{clock.format(new Date(m.created_at))}</span>
                  </p>
                  <p
                    className={`mt-0.5 whitespace-pre-wrap break-words text-[0.95rem] ${
                      fromHost
                        ? "rounded-sm border-l-4 border-yellow bg-white/[0.07] px-3 py-1.5"
                        : calledMe
                          ? "called rounded-sm border-l-4 border-yellow px-3 py-1.5"
                          : ""
                    }`}
                  >
                    {m.body}
                  </p>
                </li>
              );
            })}
          </ol>

          {typing.length > 0 && (
            <p className="mt-3 flex items-center gap-2 pl-12 text-xs text-mute" aria-live="polite">
              <span className="dribble inline-block">
                <Ball size={14} />
              </span>
              {typing.join(", ")} লিখছে
            </p>
          )}
        </div>

        {unseen > 0 && (
          <button
            type="button"
            onClick={toBottom}
            className="pass-in absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-yellow px-4 py-1.5 text-xs font-semibold text-ink shadow-lg"
          >
            {unseen}টা নতুন বার্তা
          </button>
        )}
      </div>

      {props.canPost ? (
        <div className="border-t border-line px-4 py-3">
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {QUICK_CALLS.map((call) => (
              <button
                key={call}
                type="button"
                onClick={() => send(call)}
                className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold shadow-[inset_0_0_0_1.5px_var(--line)] transition-transform hover:bg-chalk hover:text-ink active:scale-95"
              >
                {call}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => onType(e.target.value)}
              maxLength={500}
              autoComplete="off"
              className="input flex-1"
              placeholder="বার্তা লিখুন। নামে চাপ দিলে তাকে ডাকা যায়"
              aria-label="বার্তা"
            />
            <button className="btn gap-2" disabled={!draft.trim()}>
              <span className={kicking ? "kick inline-block" : "inline-block"}>
                <Ball size={18} />
              </span>
              পাঠান
            </button>
          </form>
        </div>
      ) : (
        <div className="flex items-center gap-4 border-t border-line px-4 py-4">
          {props.closed === "eliminated" && <span aria-hidden="true" className="card-flip h-12 w-8 shrink-0 rounded-[3px] bg-red" />}
          <p className="text-sm">
            {props.closed === "eliminated"
              ? "আপনি টুর্নামেন্ট থেকে বাদ পড়েছেন, তাই আর লিখতে পারবেন না। ফিড পড়া যাবে।"
              : "শেষ বাঁশি বেজে গেছে। চ্যাট বন্ধ, তবে ফিড পড়া যাবে।"}
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-card-red">
          {error}
        </p>
      )}
    </section>
  );
}
