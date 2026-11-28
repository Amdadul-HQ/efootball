export type Profile = {
  id: string;
  username: string;
  efootball_id: string | null;
  avatar_path: string | null;
  role: "user" | "admin";
};

export type TournamentStatus = "pending" | "approved" | "rejected" | "ongoing" | "completed";

export type Tournament = {
  id: string;
  host_id: string;
  title: string;
  format: "knockout" | "league";
  description: string;
  prize: string;
  entry_fee: number;
  payment_info: string;
  max_players: number;
  starts_at: string;
  status: TournamentStatus;
  is_official: boolean;
  review_note: string | null;
  winner_id: string | null;
  host: { username: string } | null;
};

type Player = { username: string; efootball_id: string | null } | null;

export type Match = {
  id: string;
  tournament_id: string;
  round: number;
  position: number;
  player1_id: string | null;
  player2_id: string | null;
  score1: number | null;
  score2: number | null;
  winner_id: string | null;
  status: "pending" | "ready" | "disputed" | "completed";
  p1: Player;
  p2: Player;
};

export const TOURNAMENT_COLUMNS =
  "id, host_id, title, format, description, prize, entry_fee, payment_info, max_players, starts_at, status, is_official, review_note, winner_id, host:profiles!tournaments_host_id_fkey(username)";

export const MATCH_COLUMNS =
  "id, tournament_id, round, position, player1_id, player2_id, score1, score2, winner_id, status, p1:profiles!matches_player1_id_fkey(username, efootball_id), p2:profiles!matches_player2_id_fkey(username, efootball_id)";

export const FORMAT_LABEL = { knockout: "নকআউট", league: "লিগ" } as const;

export type Standing = {
  player_id: string;
  username: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  points: number;
};

export type Friendly = {
  id: string;
  creator_id: string;
  opponent_id: string | null;
  note: string;
  status: "open" | "matched" | "reported" | "completed" | "cancelled";
  score_creator: number | null;
  score_opponent: number | null;
  reported_by: string | null;
  created_at: string;
  creator: { username: string; efootball_id: string | null } | null;
  opponent: { username: string; efootball_id: string | null } | null;
};

export const FRIENDLY_COLUMNS =
  "id, creator_id, opponent_id, note, status, score_creator, score_opponent, reported_by, created_at, creator:profiles!friendlies_creator_id_fkey(username, efootball_id), opponent:profiles!friendlies_opponent_id_fkey(username, efootball_id)";

export const STATUS_LABEL: Record<TournamentStatus, string> = {
  pending: "রিভিউয়ের অপেক্ষায়",
  approved: "জয়েন চলছে",
  rejected: "বাতিল",
  ongoing: "চলছে",
  completed: "শেষ",
};

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("bn-BD", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(new Date(iso));
}

export function roundName(round: number, totalRounds: number) {
  const fromEnd = totalRounds - round;
  if (fromEnd === 0) return "ফাইনাল";
  if (fromEnd === 1) return "সেমিফাইনাল";
  if (fromEnd === 2) return "কোয়ার্টার ফাইনাল";
  return `রাউন্ড ${round}`;
}
