"use client";

import { useRef } from "react";
import { photoForPlayer } from "@/lib/photos";
import { shirtNumber, tierOf, winRate, type PlayerStats } from "@/lib/players";

/**
 * The player's collectible card. Paper, like a sticker from an album, with the
 * tier as a coloured band. It tilts toward the pointer and catches the light.
 */
export function PlayerCard({ stats, size = "lg" }: { stats: PlayerStats; size?: "sm" | "lg" }) {
  const ref = useRef<HTMLDivElement>(null);
  const tier = tierOf(stats.rating);
  const number = shirtNumber(stats.username);
  const photo = photoForPlayer(stats.username, stats.avatar_path);

  function tilt(e: React.PointerEvent) {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * 14).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 16).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${((y + 0.5) * 100).toFixed(1)}%`);
  }
  function reset() {
    ref.current?.style.setProperty("--rx", "0deg");
    ref.current?.style.setProperty("--ry", "0deg");
  }

  const stat = (label: string, value: string | number) => (
    <div className="flex flex-col items-center">
      <span className="digits text-xl leading-none">{value}</span>
      <span className="mt-0.5 text-[0.7rem] text-mute">{label}</span>
    </div>
  );

  return (
    <div className="[perspective:900px]" onPointerMove={tilt} onPointerLeave={reset}>
      <div
        ref={ref}
        className={`player-card relative overflow-hidden ${size === "lg" ? "w-72" : "w-56"}`}
        style={{ "--tier": tier.color } as React.CSSProperties}
      >
        <div className="relative h-48 overflow-hidden bg-[#0b1a12]">
          {/* eslint-disable-next-line @next/next/no-img-element -- user uploads come from storage, stock photos from /public */}
          <img
            src={photo.src}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
            style={{ objectPosition: photo.position }}
          />
          {/* the tier's colour washes in from the top left, under the rating */}
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(160deg, color-mix(in srgb, ${tier.color} 55%, #0b1a12) 0%, rgb(11 26 18 / 0.55) 32%, transparent 60%), linear-gradient(0deg, rgb(11 26 18 / 0.85), transparent 35%)`,
            }}
          />
          {photo.stock && (
            <span className="absolute right-2 top-2 max-w-28 truncate text-[0.6rem] text-chalk/70" title={`ছবি: ${photo.stock.credit}, ${photo.stock.license}, Wikimedia Commons`}>
              ছবি © {photo.stock.credit}
            </span>
          )}
          <div className="absolute left-4 top-4">
            <span className="digits block text-5xl leading-none text-chalk drop-shadow-[0_2px_4px_rgb(0_0_0/0.6)]">{stats.rating}</span>
            <span className="mt-1 inline-block px-1.5 text-[0.7rem] font-bold text-ink" style={{ background: tier.color }}>
              {tier.name}
            </span>
          </div>
          {stats.titles > 0 && (
            <span className="absolute bottom-3 left-4 text-xs font-semibold text-yellow">
              {stats.titles}টা ট্রফি
            </span>
          )}
        </div>
        <div className="h-1.5" style={{ background: tier.color }} />
        <div className="px-4 pb-4 pt-3">
          <p className="flex items-baseline gap-2">
            <span className="display truncate text-2xl">{stats.username}</span>
            <span className="digits text-sm text-mute">#{number}</span>
          </p>
          <p className="text-xs text-mute">{stats.efootball_id ?? "User ID দেওয়া নেই"}</p>
          <div className="mt-3 grid grid-cols-4 gap-1 border-t border-line pt-3">
            {stat("ম্যাচ", stats.played)}
            {stat("জয়", stats.won)}
            {stat("গোল", stats.goals_for)}
            {stat("জয়%", winRate(stats))}
          </div>
        </div>
        <span className="card-sheen pointer-events-none absolute inset-0" aria-hidden="true" />
      </div>
    </div>
  );
}
