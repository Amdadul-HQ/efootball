// End-to-end check of the database rules against the LOCAL Supabase stack.
// Usage: node --env-file=.env.local scripts/e2e-local.mjs
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url ?? "")) throw new Error("Refusing to run: not a local Supabase URL");

const run = randomBytes(3).toString("hex");
const password = randomBytes(12).toString("base64url");
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

let failed = 0;
function check(name, ok, extra = "") {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
}
const denied = (res) => !!res.error || (Array.isArray(res.data) && res.data.length === 0);

async function user(name) {
  const client = createClient(url, key, { auth: { persistSession: false } });
  const username = `${name}_${run}`;
  const { data, error } = await client.auth.signUp({
    email: `${username}@test.local`,
    password,
    options: { data: { username } },
  });
  if (error || !data.session) throw new Error(`signup ${name}: ${error?.message ?? "no session"}`);
  return { client, id: data.user.id, username };
}

const anon = createClient(url, key, { auth: { persistSession: false } });
const [host, admin, p1, p2, p3] = await Promise.all(["host", "admin", "p1", "p2", "p3"].map(user));
execSync(
  `docker exec supabase_db_efootball psql -U postgres -qc "update public.profiles set role='admin' where id='${admin.id}'"`,
);

// --- profiles
check("profile row created on signup", (await p1.client.from("profiles").select("username").eq("id", p1.id).single()).data?.username === p1.username);
check("user cannot make themselves admin", denied(await p1.client.from("profiles").update({ role: "admin" }).eq("id", p1.id).select()));
check("user cannot edit another profile", denied(await p1.client.from("profiles").update({ username: "hacked" }).eq("id", p2.id).select()));

// --- hosting and approval
const base = { host_id: host.id, title: `Paid Cup ${run}`, max_players: 4, starts_at: new Date(Date.now() + 864e5).toISOString() };
check("cannot insert an already-approved tournament", denied(await host.client.from("tournaments").insert({ ...base, status: "approved" }).select()));
check("cannot host in someone else's name", denied(await p1.client.from("tournaments").insert(base).select()));
check("paid tournament needs payment info", denied(await host.client.from("tournaments").insert({ ...base, entry_fee: 50 }).select()));
const created = await host.client.from("tournaments").insert({ ...base, entry_fee: 50, payment_info: "bKash 01700000000" }).select("id, status").single();
check("host submits paid tournament as pending", created.data?.status === "pending", created.error?.message);
const tid = created.data.id;
check("pending tournament hidden from public", (await anon.from("tournaments").select("id").eq("id", tid)).data.length === 0);
check("pending tournament hidden from other users", (await p1.client.from("tournaments").select("id").eq("id", tid)).data.length === 0);
check("host cannot approve own tournament (rpc)", !!(await host.client.rpc("review_tournament", { p_tournament: tid, p_approve: true, p_note: "" })).error);
check("host cannot approve own tournament (direct update)", denied(await host.client.from("tournaments").update({ status: "approved" }).eq("id", tid).select()));
check("cannot join before approval", !!(await p1.client.rpc("join_tournament", { p_tournament: tid, p_payment_ref: "X" })).error);
check("admin approves", !(await admin.client.rpc("review_tournament", { p_tournament: tid, p_approve: true, p_note: "" })).error);
check("approved tournament is public", (await anon.from("tournaments").select("id").eq("id", tid)).data.length === 1);

// --- joining with an entry fee
check("cannot join without eFootball ID", !!(await p1.client.rpc("join_tournament", { p_tournament: tid, p_payment_ref: "TRX1" })).error);
for (const p of [p1, p2, p3]) await p.client.from("profiles").update({ efootball_id: `ID-${p.username}` }).eq("id", p.id);
check("paid join needs a transaction id", !!(await p1.client.rpc("join_tournament", { p_tournament: tid, p_payment_ref: " " })).error);
for (const p of [p1, p2, p3]) {
  const r = await p.client.rpc("join_tournament", { p_tournament: tid, p_payment_ref: `TRX-${p.username}` });
  check(`${p.username.split("_")[0]} joins (pending payment)`, !r.error, r.error?.message);
}
check("cannot join twice", !!(await p1.client.rpc("join_tournament", { p_tournament: tid, p_payment_ref: "TRX" })).error);
check("payment ref not readable from the table", !!(await p2.client.from("registrations").select("payment_ref").eq("tournament_id", tid)).error);
check("player cannot list payment refs", !!(await p1.client.rpc("pending_registrations", { p_tournament: tid })).error);
const pend = await host.client.rpc("pending_registrations", { p_tournament: tid });
check("host sees 3 pending payments", pend.data?.length === 3, pend.error?.message);
check("player cannot confirm own payment", !!(await p1.client.rpc("confirm_registration", { p_registration: pend.data[0].id, p_ok: true })).error);
check("cannot start with no confirmed players", !!(await host.client.rpc("start_tournament", { p_tournament: tid })).error);
for (const r of pend.data) await host.client.rpc("confirm_registration", { p_registration: r.id, p_ok: true });
check("player cannot start tournament", !!(await p1.client.rpc("start_tournament", { p_tournament: tid })).error);
const started = await host.client.rpc("start_tournament", { p_tournament: tid });
check("host starts tournament", !started.error, started.error?.message);
check("cannot join after start", !!(await host.client.rpc("join_tournament", { p_tournament: tid, p_payment_ref: "TRX" })).error);

// --- bracket with a bye (3 players -> 4 slots)
const load = async () => (await anon.from("matches").select("*").eq("tournament_id", tid).order("round").order("position")).data;
let ms = await load();
const bye = ms.find((m) => m.round === 1 && !m.player2_id);
const semi = ms.find((m) => m.round === 1 && m.player2_id);
let final = ms.find((m) => m.round === 2);
check("3 matches created", ms.length === 3);
check("bye match auto-completed", bye?.status === "completed" && bye.winner_id === bye.player1_id);
check("bye winner placed in final", final?.player1_id === bye?.player1_id && final.status === "pending");
check("other round-1 match is ready", semi?.status === "ready");

// --- reporting, dispute, resolution
const players = { [p1.id]: p1, [p2.id]: p2, [p3.id]: p3 };
const a = players[semi.player1_id], b = players[semi.player2_id], c = players[bye.player1_id];
async function report(p, match, s1, s2) {
  const path = `${p.id}/${match}-${Date.now()}.png`;
  const up = await p.client.storage.from("screenshots").upload(path, PNG, { contentType: "image/png" });
  if (up.error) return { error: up.error };
  return p.client.rpc("submit_report", { p_match: match, p_score1: s1, p_score2: s2, p_screenshot: path });
}
check("cannot upload into another user's folder", !!(await a.client.storage.from("screenshots").upload(`${b.id}/x.png`, PNG, { contentType: "image/png" })).error);
check("outsider cannot report", !!(await report(c, semi.id, 1, 0)).error);
check("draw is rejected", !!(await report(a, semi.id, 1, 1)).error);
check("report needs own screenshot path", !!(await a.client.rpc("submit_report", { p_match: semi.id, p_score1: 2, p_score2: 1, p_screenshot: `${b.id}/x.png` })).error);
let r = await report(a, semi.id, 2, 1);
check("first report waits for opponent", r.data === "waiting", r.error?.message);
r = await report(b, semi.id, 1, 2);
check("conflicting report becomes a dispute", r.data === "disputed", r.error?.message);
check("player cannot resolve own dispute", !!(await a.client.rpc("resolve_match", { p_match: semi.id, p_score1: 2, p_score2: 1 })).error);
check("player cannot write the match directly", denied(await a.client.from("matches").update({ status: "completed", winner_id: a.id }).eq("id", semi.id).select()));
r = await host.client.rpc("resolve_match", { p_match: semi.id, p_score1: 2, p_score2: 1 });
check("host resolves dispute", !r.error, r.error?.message);
check("resolved match cannot be changed again", !!(await admin.client.rpc("resolve_match", { p_match: semi.id, p_score1: 0, p_score2: 1 })).error);
ms = await load();
final = ms.find((m) => m.round === 2);
check("winner advanced, final is ready", final.player2_id === a.id && final.status === "ready");

r = await report(c, final.id, 0, 3);
check("final: first report waits", r.data === "waiting", r.error?.message);
r = await report(a, final.id, 0, 3);
check("final: matching reports auto-confirm", r.data === "completed", r.error?.message);
const done = (await anon.from("tournaments").select("status, winner_id").eq("id", tid).single()).data;
check("tournament completed with champion", done.status === "completed" && done.winner_id === a.id);
check("public screenshot URL works", (await fetch(`${url}/storage/v1/object/public/screenshots/${(await anon.from("match_reports").select("screenshot_path").eq("match_id", final.id).limit(1)).data[0].screenshot_path}`)).ok);
const log = (await anon.from("audit_log").select("action").eq("tournament_id", tid)).data.map((x) => x.action);
check("audit log recorded the key events", ["tournament_approved", "payment_confirmed", "tournament_started", "match_disputed", "match_resolved_by_official", "match_confirmed_by_players"].every((x) => log.includes(x)), log.join(","));

// --- free tournament, host playing in own match, rejection
const free = (await host.client.from("tournaments").insert({ ...base, title: `Free Cup ${run}` }).select("id").single()).data.id;
await admin.client.rpc("review_tournament", { p_tournament: free, p_approve: true, p_note: "" });
await host.client.from("profiles").update({ efootball_id: "ID-host" }).eq("id", host.id);
await host.client.rpc("join_tournament", { p_tournament: free, p_payment_ref: "" });
await p1.client.rpc("join_tournament", { p_tournament: free, p_payment_ref: "" });
const regs = (await anon.from("registrations").select("status").eq("tournament_id", free)).data;
check("free join is confirmed instantly", regs.length === 2 && regs.every((x) => x.status === "confirmed"));
await host.client.rpc("start_tournament", { p_tournament: free });
const fm = (await anon.from("matches").select("id").eq("tournament_id", free).single()).data;
check("host cannot rule on a match they play in", !!(await host.client.rpc("resolve_match", { p_match: fm.id, p_score1: 5, p_score2: 0 })).error);
check("admin can rule on it", !(await admin.client.rpc("resolve_match", { p_match: fm.id, p_score1: 0, p_score2: 1 })).error);
check("2-player tournament completes", (await anon.from("tournaments").select("status").eq("id", free).single()).data.status === "completed");

const rej = (await host.client.from("tournaments").insert({ ...base, title: `Bad Cup ${run}` }).select("id").single()).data.id;
await admin.client.rpc("review_tournament", { p_tournament: rej, p_approve: false, p_note: "prize unclear" });
check("rejected tournament stays hidden", (await anon.from("tournaments").select("id").eq("id", rej)).data.length === 0);
check("host sees rejection reason", (await host.client.from("tournaments").select("review_note").eq("id", rej).single()).data?.review_note === "prize unclear");

// --- league: 3 players, every pair once, draws allowed
check("league over 16 players is rejected", denied(await host.client.from("tournaments").insert({ ...base, title: `Big League ${run}`, format: "league", max_players: 32 }).select()));
const lid = (await host.client.from("tournaments").insert({ ...base, title: `League ${run}`, format: "league" }).select("id").single()).data.id;
await admin.client.rpc("review_tournament", { p_tournament: lid, p_approve: true, p_note: "" });
for (const p of [p1, p2, p3]) await p.client.rpc("join_tournament", { p_tournament: lid, p_payment_ref: "" });
check("league starts", !(await host.client.rpc("start_tournament", { p_tournament: lid })).error);
const lms = (await anon.from("matches").select("*").eq("tournament_id", lid).order("round")).data;
const pairs = new Set(lms.map((m) => [m.player1_id, m.player2_id].sort().join("-")));
check("league has one match per pair", lms.length === 3 && pairs.size === 3 && lms.every((m) => m.status === "ready"));
check("no player plays twice on a matchday", [1, 2, 3].every((rd) => lms.filter((m) => m.round === rd).length === 1));
const between = (x, y) => lms.find((m) => [m.player1_id, m.player2_id].includes(x.id) && [m.player1_id, m.player2_id].includes(y.id));
// p1 beats p2 2-0, p1 draws p3 1-1, p3 beats p2 3-0  ->  p3 wins on goal difference
const settle = (m, winner, w, l) => host.client.rpc("resolve_match", { p_match: m.id, p_score1: m.player1_id === winner.id ? w : l, p_score2: m.player1_id === winner.id ? l : w });
check("league result recorded", !(await settle(between(p1, p2), p1, 2, 0)).error);
const drawMatch = between(p1, p3);
const dp1 = players[drawMatch.player1_id], dp2 = players[drawMatch.player2_id];
r = await report(dp1, drawMatch.id, 1, 1);
check("league accepts a draw report", r.data === "waiting", r.error?.message);
r = await report(dp2, drawMatch.id, 1, 1);
check("matching draw reports auto-confirm", r.data === "completed", r.error?.message);
check("league still ongoing with a match left", (await anon.from("tournaments").select("status").eq("id", lid).single()).data.status === "ongoing");
await settle(between(p3, p2), p3, 3, 0);
const table = (await anon.rpc("league_standings", { p_tournament: lid })).data;
check("standings: points and order", table.map((x) => `${x.username.split("_")[0]}:${x.points}`).join(" ") === "p3:4 p1:4 p2:0", JSON.stringify(table.map((x) => [x.username, x.points, x.goals_for - x.goals_against])));
check("standings: draw counted for both", table[0].drawn === 1 && table[1].drawn === 1 && table[2].lost === 2);
const ldone = (await anon.from("tournaments").select("status, winner_id").eq("id", lid).single()).data;
check("league completes with table leader as champion", ldone.status === "completed" && ldone.winner_id === p3.id);

// --- friendly lobby
const noId = await user("noid");
check("friendly needs eFootball ID", !!(await noId.client.rpc("create_friendly", { p_note: "x" })).error);
const fr = await p1.client.rpc("create_friendly", { p_note: "8 min, any strength" });
check("player opens a friendly", !fr.error && !!fr.data, fr.error?.message);
check("only one open friendly at a time", !!(await p1.client.rpc("create_friendly", { p_note: "again" })).error);
check("cannot accept own friendly", !!(await p1.client.rpc("accept_friendly", { p_friendly: fr.data })).error);
check("friendly cannot be written directly", denied(await p2.client.from("friendlies").update({ opponent_id: p2.id, status: "matched" }).eq("id", fr.data).select()));
check("opponent accepts", !(await p2.client.rpc("accept_friendly", { p_friendly: fr.data })).error);
check("third player cannot accept a taken friendly", !!(await p3.client.rpc("accept_friendly", { p_friendly: fr.data })).error);
check("outsider cannot report a friendly", !!(await p3.client.rpc("report_friendly", { p_friendly: fr.data, p_score_creator: 9, p_score_opponent: 0 })).error);
check("player reports friendly score", !(await p1.client.rpc("report_friendly", { p_friendly: fr.data, p_score_creator: 2, p_score_opponent: 2 })).error);
check("reporter cannot confirm own score", !!(await p1.client.rpc("confirm_friendly", { p_friendly: fr.data })).error);
check("opponent confirms", !(await p2.client.rpc("confirm_friendly", { p_friendly: fr.data })).error);
const fdone = (await anon.from("friendlies").select("status, score_creator, score_opponent").eq("id", fr.data).single()).data;
check("friendly completed with score", fdone.status === "completed" && fdone.score_creator === 2 && fdone.score_opponent === 2);
const fr2 = await p3.client.rpc("create_friendly", { p_note: "" });
check("outsider cannot cancel", !!(await p2.client.rpc("cancel_friendly", { p_friendly: fr2.data })).error);
check("creator cancels open friendly", !(await p3.client.rpc("cancel_friendly", { p_friendly: fr2.data })).error);

// --- contact and coin shop
check("visitor can send a contact message", !(await anon.from("contact_messages").insert({ name: "Visitor", contact: "017", message: "hello there" })).error);
check("cannot send a message as someone else", !!(await p1.client.from("contact_messages").insert({ sender_id: p2.id, name: "x", contact: "017", message: "hello there" })).error);
check("players cannot read contact messages", (await p1.client.from("contact_messages").select("id")).data.length === 0);
check("owner reads contact messages", (await admin.client.from("contact_messages").select("id")).data.length > 0);
check("player cannot add a coin package", denied(await p1.client.from("coin_packages").insert({ title: "Fake", coins: 999, price: 1 }).select()));
const pkg = (await admin.client.from("coin_packages").insert({ title: `Pack ${run}`, coins: 500, price: 550 }).select("id").single()).data;
check("owner adds a coin package", !!pkg);
check("player cannot change shop payment number", denied(await p1.client.from("shop_settings").update({ payment_info: "send to me" }).eq("id", true).select()));
await admin.client.from("shop_settings").update({ payment_info: "bKash 017" }).eq("id", true);
check("order needs a transaction id", !!(await p1.client.rpc("place_coin_order", { p_package: pkg.id, p_payment_ref: "" })).error);
const order = await p1.client.rpc("place_coin_order", { p_package: pkg.id, p_payment_ref: `TRX${run}` });
check("player places a coin order", !order.error && !!order.data, order.error?.message);
check("buyer sees own order", (await p1.client.from("coin_orders").select("id").eq("id", order.data)).data.length === 1);
check("other players cannot see the order", (await p2.client.from("coin_orders").select("id").eq("id", order.data)).data.length === 0);
check("buyer cannot mark own order delivered (rpc)", !!(await p1.client.rpc("handle_coin_order", { p_order: order.data, p_deliver: true, p_note: "x" })).error);
check("buyer cannot mark own order delivered (direct)", denied(await p1.client.from("coin_orders").update({ status: "delivered" }).eq("id", order.data).select()));
check("delivery needs a note", !!(await admin.client.rpc("handle_coin_order", { p_order: order.data, p_deliver: true, p_note: " " })).error);
await admin.client.from("coin_packages").update({ price: 9999 }).eq("id", pkg.id);
check("owner delivers the order", !(await admin.client.rpc("handle_coin_order", { p_order: order.data, p_deliver: true, p_note: "CODE-123" })).error);
const got = (await p1.client.from("coin_orders").select("status, delivery_note, price").eq("id", order.data).single()).data;
check("buyer sees delivery note; price kept from order time", got.status === "delivered" && got.delivery_note === "CODE-123" && got.price === 550);
check("handled order cannot be handled again", !!(await admin.client.rpc("handle_coin_order", { p_order: order.data, p_deliver: false, p_note: "x" })).error);
await admin.client.from("coin_packages").update({ is_active: false }).eq("id", pkg.id);
check("inactive package cannot be ordered", !!(await p2.client.rpc("place_coin_order", { p_package: pkg.id, p_payment_ref: "T" })).error);

// --- tournament chat: players only, and not after being knocked out
const cid = (await host.client.from("tournaments").insert({ ...base, title: `Chat Cup ${run}` }).select("id").single()).data.id;
await admin.client.rpc("review_tournament", { p_tournament: cid, p_approve: true, p_note: "" });
for (const p of [p1, p2, p3]) await p.client.rpc("join_tournament", { p_tournament: cid, p_payment_ref: "" });
const say = (u, body, as = u.id) => u.client.from("tournament_messages").insert({ tournament_id: cid, sender_id: as, body }).select("id");
const reads = async (u) => (await u.client.from("tournament_messages").select("id").eq("tournament_id", cid)).data?.length ?? 0;
check("player chats before the start", !(await say(p1, "কখন শুরু হবে?")).error);
check("host chats in own tournament", !(await say(host, "রাত ৯টায়")).error);
check("empty message rejected", !!(await say(p1, "   ")).error);
check("cannot post as another player", !!(await say(p1, "fake", p2.id)).error);
check("non-participant cannot post", !!(await say(noId, "hi")).error);
check("non-participant cannot read the chat", (await reads(noId)) === 0);
check("visitor cannot read the chat", (await reads({ client: anon })) === 0);
check("participant reads the chat", (await reads(p2)) === 2);
await host.client.rpc("start_tournament", { p_tournament: cid });
const cms = (await anon.from("matches").select("*").eq("tournament_id", cid)).data;
const csemi = cms.find((m) => m.round === 1 && m.player2_id);
const cWinner = players[csemi.player1_id], cLoser = players[csemi.player2_id];
const cBye = players[cms.find((m) => m.round === 1 && !m.player2_id).player1_id];
check("players chat while the tournament runs", !(await say(cLoser, "gl")).error);
await host.client.rpc("resolve_match", { p_match: csemi.id, p_score1: 2, p_score2: 0 });
check("knocked-out player cannot post", !!(await say(cLoser, "rematch?")).error);
check("knocked-out player cannot edit old messages", denied(await cLoser.client.from("tournament_messages").update({ body: "x" }).eq("sender_id", cLoser.id).select()));
check("knocked-out player can still read", (await reads(cLoser)) === 3);
check("winner keeps chatting", !(await say(cWinner, "ফাইনালে দেখা হবে")).error);
check("player with a bye keeps chatting", !(await say(cBye, "ready")).error);
const cfinal = (await anon.from("matches").select("id").eq("tournament_id", cid).eq("round", 2).single()).data;
await host.client.rpc("resolve_match", { p_match: cfinal.id, p_score1: 1, p_score2: 0 });
check("chat closes when the tournament ends", !!(await say(cWinner, "gg")).error && !!(await say(host, "gg")).error);
check("chat is closed on a finished league too", (await p2.client.rpc("can_chat", { p_tournament: lid })).data === false);

// --- profile photos and player stats
check("player uploads own photo", !(await p1.client.storage.from("avatars").upload(`${p1.id}/me.png`, PNG, { contentType: "image/png" })).error);
check("cannot upload into another player's photo folder", !!(await p1.client.storage.from("avatars").upload(`${p2.id}/x.png`, PNG, { contentType: "image/png" })).error);
check("player sets own photo", !denied(await p1.client.from("profiles").update({ avatar_path: `${p1.id}/me.png` }).eq("id", p1.id).select()));
check("cannot point own photo at another player's file", denied(await p2.client.from("profiles").update({ avatar_path: `${p1.id}/me.png` }).eq("id", p2.id).select()));
const st = (await anon.rpc("player_stats", { p_username: p1.username })).data?.[0];
check("player stats are public and include the photo", st?.avatar_path === `${p1.id}/me.png` && st.played > 0 && st.rating >= 40 && st.rating <= 99);
const p1Matches = (await anon.from("matches").select("id").eq("status", "completed").not("player2_id", "is", null).or(`player1_id.eq.${p1.id},player2_id.eq.${p1.id}`)).data.length;
check("stats count tournament matches only, not friendlies", st?.played === p1Matches, `${st?.played} vs ${p1Matches}`);

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
