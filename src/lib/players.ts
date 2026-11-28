export type PlayerStats = {
  player_id: string;
  username: string;
  efootball_id: string | null;
  avatar_path: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  titles: number;
  rating: number;
  form: ("W" | "D" | "L")[];
};

export type Tier = { key: "legend" | "pro" | "semi" | "rookie"; name: string; color: string; next: number | null };

/** Card tiers, from the rating the database works out from real results. */
export function tierOf(rating: number): Tier {
  if (rating >= 80) return { key: "legend", name: "লেজেন্ড", color: "var(--color-gold)", next: null };
  if (rating >= 65) return { key: "pro", name: "প্রো", color: "var(--color-silver)", next: 80 };
  if (rating >= 55) return { key: "semi", name: "সেমি-প্রো", color: "var(--color-bronze)", next: 65 };
  return { key: "rookie", name: "রুকি", color: "#7f948a", next: 55 };
}

/** A stable shirt number from the username, so the same player always wears the same number. */
export function shirtNumber(username: string) {
  let h = 0;
  for (const ch of username) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 98) + 1;
}

export const winRate = (s: PlayerStats) => (s.played ? Math.round((s.won / s.played) * 100) : 0);
