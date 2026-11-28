import Link from "next/link";
import { FORMAT_LABEL, STATUS_LABEL, formatDate, type Tournament } from "@/lib/types";

/** A tournament drawn as a match ticket: details on the left, tear-off stub with format and entry on the right. */
export function TournamentCard({ t }: { t: Tournament }) {
  return (
    <Link href={`/tournaments/${t.id}`} className="ticket">
      <div className="min-w-0 p-4">
        <p className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          {t.status === "ongoing" && <span className="live-dot" />}
          <span className={t.status === "ongoing" ? "text-red" : "text-mute"}>{STATUS_LABEL[t.status]}</span>
          {t.is_official && <span className="rounded-sm bg-yellow px-1.5 py-0.5 text-ink">অফিসিয়াল</span>}
        </p>
        <h3 className="display mt-1.5 text-2xl">{t.title}</h3>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
          <dt className="text-mute">শুরু</dt>
          <dd>{formatDate(t.starts_at)}</dd>
          <dt className="text-mute">হোস্ট</dt>
          <dd className="truncate">{t.host?.username ?? "?"}</dd>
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
        <span className="display text-3xl text-goal">{t.entry_fee === 0 ? "ফ্রি" : `৳${t.entry_fee}`}</span>
        <span className="text-xs text-mute">{t.entry_fee === 0 ? "এন্ট্রি" : "এন্ট্রি ফি"}</span>
        <span className="mt-1 text-xs font-semibold">{t.max_players} জন</span>
      </div>
    </Link>
  );
}
