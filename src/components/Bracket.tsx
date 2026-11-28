import Link from "next/link";
import { roundName, type Match } from "@/lib/types";

function Side({ name, score, won, lost }: { name: string | undefined; score: number | null; won: boolean; lost: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 px-3 py-1.5 text-sm ${lost ? "text-mute line-through decoration-chalk/30" : ""}`}>
      <span className={`truncate ${won ? "font-semibold" : ""} ${name ? "" : "text-mute/60"}`}>{name ?? "অপেক্ষায়"}</span>
      <span className={`digits min-w-6 text-center text-base ${won ? "bg-yellow text-ink" : ""}`}>{score ?? ""}</span>
    </div>
  );
}

function MatchBox({ m }: { m: Match }) {
  const bye = m.status === "completed" && !m.player2_id;
  const done = m.status === "completed" && !!m.winner_id;
  return (
    <Link
      href={`/matches/${m.id}`}
      className={`relative block w-full divide-y divide-chalk/10 bg-[#0b1a12] shadow-[inset_0_0_0_1px_rgb(244_246_241/0.14)] transition-transform hover:-translate-y-0.5 hover:shadow-[inset_0_0_0_1px_rgb(244_246_241/0.5)] ${
        m.status === "disputed" ? "border-l-4 border-red" : m.status === "ready" ? "border-l-4 border-yellow" : ""
      }`}
    >
      {m.status === "ready" && (
        <span className="absolute -top-2 right-2 bg-yellow px-1.5 text-[0.65rem] font-bold leading-4 text-ink">খেলা বাকি</span>
      )}
      {m.status === "disputed" && (
        <span className="absolute -top-2 right-2 bg-red px-1.5 text-[0.65rem] font-bold leading-4 text-chalk">dispute</span>
      )}
      <Side name={m.p1?.username} score={m.score1} won={done && m.winner_id === m.player1_id} lost={done && !bye && m.winner_id !== m.player1_id} />
      <Side
        name={bye ? "বাই" : m.p2?.username}
        score={m.score2}
        won={done && m.winner_id === m.player2_id}
        lost={done && !bye && m.winner_id !== m.player2_id}
      />
    </Link>
  );
}

/**
 * Knockout draw. Each round is a column; matches that feed the same next match
 * are joined by a chalk bracket line, and a stub carries the winner across.
 */
export function Bracket({ matches }: { matches: Match[] }) {
  const totalRounds = Math.max(...matches.map((m) => m.round));
  const rounds = Array.from({ length: totalRounds }, (_, i) =>
    matches.filter((m) => m.round === i + 1).sort((a, b) => a.position - b.position),
  );
  const firstRound = rounds[0]?.length ?? 1;

  return (
    <div className="overflow-x-auto pb-3">
      <div className="flex min-w-max gap-10" style={{ minHeight: `${Math.max(firstRound, 2) * 5.75}rem` }}>
        {rounds.map((round, r) => {
          const last = r === rounds.length - 1;
          const pairs = last ? [round] : Array.from({ length: Math.ceil(round.length / 2) }, (_, k) => round.slice(k * 2, k * 2 + 2));
          return (
            <div key={r} className="flex w-56 flex-col">
              <h3 className="display mb-3 text-lg">{roundName(r + 1, totalRounds)}</h3>
              <div className="flex flex-1 flex-col">
                {pairs.map((pair, k) => (
                  <div key={k} className="relative flex flex-1 flex-col">
                    {pair.map((m) => (
                      <div key={m.id} className="relative flex flex-1 items-center py-2">
                        {r > 0 && <span aria-hidden="true" className="absolute -left-5 top-1/2 w-5 border-t-2 border-chalk/30" />}
                        <MatchBox m={m} />
                      </div>
                    ))}
                    {!last && pair.length === 2 && (
                      <>
                        <span aria-hidden="true" className="absolute -right-5 bottom-1/4 top-1/4 w-5 border-y-2 border-r-2 border-chalk/30" />
                        <span aria-hidden="true" className="absolute -right-10 top-1/2 w-5 border-t-2 border-chalk/30" />
                      </>
                    )}
                    {!last && pair.length === 1 && (
                      <span aria-hidden="true" className="absolute -right-10 top-1/2 w-10 border-t-2 border-chalk/30" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
