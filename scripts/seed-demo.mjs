// Fills the LOCAL database with demo players, tournaments and friendlies so the
// UI has something to show. Usage: pnpm db:seed (on a freshly reset database).
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url ?? "")) throw new Error("Refusing to seed: not a local Supabase URL");

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const ok = (res, what) => {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
};

async function account(username, email, password) {
  const client = createClient(url, key, { auth: { persistSession: false } });
  const res = await client.auth.signUp({ email, password, options: { data: { username } } });
  const { user } = ok(res, `signup ${username}`);
  const digits = createHash("md5").update(username).digest("hex").replace(/\D/g, "").padEnd(9, "7").slice(0, 9);
  const efootballId = `${username.slice(0, 4).toUpperCase()}-${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6, 9)}`;
  ok(await client.from("profiles").update({ efootball_id: efootballId }).eq("id", user.id), "profile");
  return { client, id: user.id, username };
}
const demoPassword = (name) => createHash("sha256").update(`${url}:${name}`).digest("base64url").slice(0, 20);

const owner = await account("arena_official", process.env.DEMO_OWNER_EMAIL, process.env.DEMO_OWNER_PASSWORD);
execSync(`docker exec supabase_db_efootball psql -U postgres -qc "update public.profiles set role='admin' where id='${owner.id}'"`);

const names = [
  "rafi_10", "tanvir_gk", "shuvo_cr7", "nayeem_fc", "sakib_dribble", "mehedi_xi", "arif_striker", "jubayer_07",
  "rakib_tiki", "imran_pes", "fahim_volley", "sajid_wing", "tamim_9", "ovi_playmaker", "nahid_cb", "rony_freekick",
];
const P = await Promise.all(names.map((n) => account(n, `${n}@test.local`, demoPassword(n))));
const byId = Object.fromEntries(P.map((p) => [p.id, p]));
const days = (n) => new Date(Date.now() + n * 864e5).toISOString();

async function tournament(host, fields, { approve = true } = {}) {
  const row = ok(await host.client.from("tournaments").insert({ host_id: host.id, ...fields }).select("id").single(), fields.title);
  if (approve) ok(await owner.client.rpc("review_tournament", { p_tournament: row.id, p_approve: true, p_note: "" }), "approve");
  return row.id;
}
async function join(tid, players, host) {
  for (const p of players) ok(await p.client.rpc("join_tournament", { p_tournament: tid, p_payment_ref: `TRX${p.username.toUpperCase()}` }), "join");
  if (host) {
    const pending = ok(await host.client.rpc("pending_registrations", { p_tournament: tid }), "pending");
    for (const r of pending) ok(await host.client.rpc("confirm_registration", { p_registration: r.id, p_ok: true }), "confirm");
  }
}
const matchesOf = async (tid) =>
  ok(await owner.client.from("matches").select("*").eq("tournament_id", tid).order("round").order("position"), "matches");
const settle = (m, s1, s2) => owner.client.rpc("resolve_match", { p_match: m.id, p_score1: s1, p_score2: s2 }).then((r) => ok(r, "resolve"));
async function report(p, m, s1, s2) {
  const path = `${p.id}/${m.id}-${Date.now()}.png`;
  ok(await p.client.storage.from("screenshots").upload(path, PNG, { contentType: "image/png" }), "upload");
  ok(await p.client.rpc("submit_report", { p_match: m.id, p_score1: s1, p_score2: s2, p_screenshot: path }), "report");
}

// 1. Official knockout, semi-finals under way, one of them disputed.
const cup = await tournament(owner, {
  title: "Winter Champions Cup",
  format: "knockout",
  description: "ম্যাচ টাইম ৮ মিনিট · Team Strength লিমিট নেই · Extra Time ও Penalty চালু\nপ্রতি রাউন্ডের জন্য ২৪ ঘণ্টা সময়। সময়মতো না খেললে walkover।",
  prize: "চ্যাম্পিয়ন ৳২,০০০ · রানার-আপ ৳৫০০",
  max_players: 8,
  starts_at: days(-1),
});
await join(cup, P.slice(0, 8));
ok(await owner.client.rpc("start_tournament", { p_tournament: cup }), "start cup");
const quarterScores = [[3, 1], [0, 2], [2, 1], [4, 3]];
for (const [i, m] of (await matchesOf(cup)).filter((m) => m.round === 1).entries()) await settle(m, ...quarterScores[i]);
const [semi1, semi2] = (await matchesOf(cup)).filter((m) => m.round === 2);
await report(byId[semi1.player1_id], semi1, 2, 1);
await report(byId[semi1.player2_id], semi1, 1, 2);
await report(byId[semi2.player1_id], semi2, 1, 0);

// 2. Community league, half played.
const league = await tournament(P[8], {
  title: "Dhaka Friday League",
  format: "league",
  description: "৬ জনের লিগ, সবাই সবার সাথে একবার। ম্যাচ টাইম ১০ মিনিট, Team Strength ৩২০০-এর নিচে।",
  prize: "চ্যাম্পিয়ন ৳১,০০০ (bKash)",
  max_players: 8,
  starts_at: days(-3),
});
await join(league, P.slice(8, 14));
ok(await P[8].client.rpc("start_tournament", { p_tournament: league }), "start league");
const leagueScores = [[2, 2], [1, 0], [3, 2], [0, 1], [4, 1], [1, 1], [2, 0], [0, 3], [2, 1]];
for (const [i, m] of (await matchesOf(league)).slice(0, leagueScores.length).entries()) await settle(m, ...leagueScores[i]);

// 3. Paid knockout, registration open, some payments still unverified.
const paid = await tournament(P[2], {
  title: "Sylhet Night Knockout",
  format: "knockout",
  description: "১৬ জনের নকআউট। ম্যাচ টাইম ৮ মিনিট। ফাইনাল ২ লেগ নয়, এক ম্যাচ।",
  prize: "চ্যাম্পিয়ন ৳১,২০০ · রানার-আপ ৳৩০০",
  entry_fee: 100,
  payment_info: "bKash 01700-000000 (Send Money)",
  max_players: 16,
  starts_at: days(2),
});
await join(paid, P.slice(4, 11), P[2]);
await join(paid, P.slice(11, 14));

// 4. Official free league, registration open.
const open = await tournament(owner, {
  title: "Beginners Open League",
  format: "league",
  description: "নতুনদের জন্য ফ্রি লিগ। Team Strength ৩০০০-এর নিচে। কোনো এন্ট্রি ফি নেই।",
  prize: "চ্যাম্পিয়ন ৳৫০০ মোবাইল রিচার্জ",
  max_players: 8,
  starts_at: days(4),
});
await join(open, [P[0], P[5], P[12], P[15]]);

// 5. Finished knockout.
const done = await tournament(P[1], {
  title: "Chattogram Mini Cup",
  format: "knockout",
  description: "৪ জনের দ্রুত নকআউট।",
  prize: "৳৪০০",
  max_players: 4,
  starts_at: days(-6),
});
await join(done, [P[1], P[3], P[9], P[14]]);
ok(await P[1].client.rpc("start_tournament", { p_tournament: done }), "start mini");
for (const m of (await matchesOf(done)).filter((m) => m.round === 1)) await settle(m, 2, 1);
await settle((await matchesOf(done)).find((m) => m.round === 2), 1, 3);

// 5b. A season of finished community cups, so ratings, tiers and form have history.
// Fixed outcomes (no randomness) so every reseed looks the same.
const strength = Object.fromEntries(P.map((p, i) => [p.id, [9, 3, 6, 4, 8, 5, 7, 2, 6, 3, 8, 5, 7, 4, 2, 6][i]]));
const cupNames = ["Mirpur Monday Cup", "Uttara Night Cup", "Khulna Kickoff", "Barishal Blitz", "Comilla Classic", "Gazipur Golden Cup"];
for (const [c, title] of cupNames.entries()) {
  const entrants = Array.from({ length: 8 }, (_, k) => P[(c * 5 + k * 3) % P.length]);
  const host = entrants[0];
  const id = await tournament(host, {
    title,
    format: "knockout",
    description: "৮ জনের নকআউট, ম্যাচ টাইম ৮ মিনিট।",
    prize: "৳৫০০",
    max_players: 8,
    starts_at: days(-40 + c * 5),
  });
  await join(id, entrants);
  ok(await host.client.rpc("start_tournament", { p_tournament: id }), "start season cup");
  for (let round = 1; round <= 3; round++) {
    for (const m of (await matchesOf(id)).filter((x) => x.round === round && x.status === "ready")) {
      const s1 = strength[m.player1_id] + ((c + m.position) % 3);
      const s2 = strength[m.player2_id] + ((c + round) % 3);
      const a = Math.min(6, Math.max(0, Math.round(s1 / 3)));
      const b = Math.min(6, Math.max(0, Math.round(s2 / 3)));
      await settle(m, a === b ? a + (s1 >= s2 ? 1 : 0) : a, a === b ? b + (s1 >= s2 ? 0 : 1) : b);
    }
  }
}

// 6. Waiting for the owner's review.
await tournament(P[6], {
  title: "Rajshahi Weekend Cup",
  format: "knockout",
  description: "৮ জনের নকআউট, শুক্রবার রাত ৯টায়।",
  prize: "৳৮০০",
  entry_fee: 50,
  payment_info: "Nagad 01800-000000",
  max_players: 8,
  starts_at: days(5),
}, { approve: false });

// Friendlies: open requests, one in progress, a few finished.
ok(await P[0].client.rpc("create_friendly", { p_note: "৮ মিনিট, যেকোনো Team Strength" }), "friendly");
ok(await P[7].client.rpc("create_friendly", { p_note: "Team Strength ৩১০০-এর নিচে, Extra Time বন্ধ" }), "friendly");
ok(await P[13].client.rpc("create_friendly", { p_note: "" }), "friendly");
for (const [a, b, s] of [[3, 4, [2, 1]], [10, 11, [0, 0]], [5, 6, [3, 4]]]) {
  const id = ok(await P[a].client.rpc("create_friendly", { p_note: "" }), "friendly");
  ok(await P[b].client.rpc("accept_friendly", { p_friendly: id }), "accept");
  ok(await P[a].client.rpc("report_friendly", { p_friendly: id, p_score_creator: s[0], p_score_opponent: s[1] }), "report");
  ok(await P[b].client.rpc("confirm_friendly", { p_friendly: id }), "confirm");
}
const live = ok(await P[15].client.rpc("create_friendly", { p_note: "১০ মিনিট" }), "friendly");
ok(await owner.client.rpc("accept_friendly", { p_friendly: live }), "accept");

// Tournament chat.
const chatIn = (tid, lines) => lines.reduce((prev, [who, body]) => prev.then(() => who.client.from("tournament_messages").insert({ tournament_id: tid, sender_id: who.id, body }).then((r) => ok(r, "chat"))), Promise.resolve());
await chatIn(cup, [
  [owner, "সেমিফাইনালের জন্য আজ রাত ১১টা পর্যন্ত সময়। খেলা শেষে দুজনই স্ক্রিনশট দিন।"],
  [byId[semi2.player1_id], "আমি রাত ৯টায় ফ্রি আছি"],
  [byId[semi2.player2_id], "ঠিক আছে, ৯টায় রুম খুলছি"],
  [byId[semi1.player1_id], "আমাদের ম্যাচের স্কোর মিলছে না, হোস্ট একটু দেখবেন"],
]);
await chatIn(league, [
  [P[8], "ম্যাচ ডে ৪ শুক্রবার রাতের মধ্যে শেষ করতে হবে"],
  [P[12], "আমার ম্যাচ কাল দুপুরে খেলতে পারব"],
]);
await chatIn(paid, [[P[2], "১৬ জন পূর্ণ হলেই শুরু করব। যাদের পেমেন্ট যাচাই বাকি, একটু অপেক্ষা করুন।"]]);

// Coin shop: packages, payment details, one waiting order, one delivered.
ok(await owner.client.from("shop_settings").update({
  payment_info: "bKash 01700-000000 (Send Money)",
  delivery_info: "পেমেন্ট মেলানোর পর Google Play গিফট কার্ড কোড এই পেজে আপনার অর্ডারে দেওয়া হবে। কোডটা Play Store-এ redeem করে গেমের ভেতর থেকে কয়েন কিনুন। সাধারণত ৩০ মিনিটের মধ্যে ডেলিভারি হয়।",
}).eq("id", true), "shop settings");
const packs = ok(await owner.client.from("coin_packages").insert([
  { title: "স্টার্টার", coins: 130, price: 150 },
  { title: "জনপ্রিয়", coins: 550, price: 600 },
  { title: "বড় প্যাক", coins: 1040, price: 1100 },
  { title: "স্কোয়াড বিল্ডার", coins: 2130, price: 2200 },
]).select("id, coins"), "packages");
ok(await P[0].client.rpc("place_coin_order", { p_package: packs[1].id, p_payment_ref: "9KD72HXQ1" }), "order");
const delivered = ok(await P[4].client.rpc("place_coin_order", { p_package: packs[0].id, p_payment_ref: "8JC51GWP0" }), "order");
ok(await owner.client.rpc("handle_coin_order", { p_order: delivered, p_deliver: true, p_note: "গিফট কার্ড কোড: DEMO-XXXX-XXXX-XXXX" }), "deliver");
ok(await P[9].client.from("contact_messages").insert({ sender_id: P[9].id, name: "imran_pes", contact: "01900-000000", message: "Chattogram Mini Cup-এর প্রাইজ এখনো পাইনি। হোস্টের সাথে কথা বলে দেখবেন?" }), "contact");

console.log(`Seeded ${P.length} players, ${6 + cupNames.length} tournaments, 7 friendlies. Owner login: ${process.env.DEMO_OWNER_EMAIL} (password in .env.local)`);
