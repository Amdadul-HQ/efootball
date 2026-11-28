// Local-only helper: a second player who joins a tournament, or reports a score.
// node --env-file=.env.local scripts/local-opponent.mjs join <tournamentId>
// node --env-file=.env.local scripts/local-opponent.mjs report <tournamentId> <score1> <score2>
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url ?? "")) throw new Error("local Supabase only");
const [cmd, tid, s1, s2] = process.argv.slice(2);
const db = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const email = "opponent@test.local";
const password = createHash("sha256").update(`${url}:${email}`).digest("base64url").slice(0, 20);

let { data } = await db.auth.signInWithPassword({ email, password });
if (!data.session) ({ data } = await db.auth.signUp({ email, password, options: { data: { username: "opponent" } } }));
const me = data.user.id;

if (cmd === "join") {
  await db.from("profiles").update({ efootball_id: "OPPO-999-888-777" }).eq("id", me);
  const r = await db.rpc("join_tournament", { p_tournament: tid, p_payment_ref: "" });
  console.log(r.error?.message ?? "joined");
} else {
  const { data: m } = await db.from("matches").select("id").eq("tournament_id", tid).in("status", ["ready", "disputed"]).or(`player1_id.eq.${me},player2_id.eq.${me}`).single();
  const path = `${me}/${m.id}-${Date.now()}.png`;
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  await db.storage.from("screenshots").upload(path, png, { contentType: "image/png" });
  const r = await db.rpc("submit_report", { p_match: m.id, p_score1: Number(s1), p_score2: Number(s2), p_screenshot: path });
  console.log(r.error?.message ?? r.data, m.id);
}
