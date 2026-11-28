"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function fail(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export async function signIn(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: text(form, "email"),
    password: text(form, "password"),
  });
  if (error) fail("/login", "ইমেইল বা পাসওয়ার্ড ভুল");
  revalidatePath("/", "layout");
  redirect("/");
}

export async function signUp(form: FormData) {
  const username = text(form, "username");
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
    fail("/login?mode=signup", "ইউজারনেম ৩-২৪ অক্ষর; শুধু ইংরেজি অক্ষর, সংখ্যা ও _");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: text(form, "email"),
    password: text(form, "password"),
    options: { data: { username } },
  });
  if (error) fail("/login?mode=signup", error.message);
  revalidatePath("/", "layout");
  if (!data.session) {
    redirect(`/login?notice=${encodeURIComponent("ইমেইলে পাঠানো লিংকে ক্লিক করে অ্যাকাউন্ট চালু করুন")}`);
  }
  redirect("/profile");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function updateProfile(form: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const username = text(form, "username");
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
    fail("/profile", "ইউজারনেম ৩-২৪ অক্ষর; শুধু ইংরেজি অক্ষর, সংখ্যা ও _");
  }
  const { error } = await supabase
    .from("profiles")
    .update({ username, efootball_id: text(form, "efootball_id") || null })
    .eq("id", user.id);
  if (error) {
    fail("/profile", error.code === "23505" ? "এই ইউজারনেম আগেই নেওয়া হয়েছে" : error.message);
  }
  revalidatePath("/", "layout");
  redirect(`/profile?notice=${encodeURIComponent("সেভ হয়েছে")}`);
}

export async function createTournament(form: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const path = "/tournaments/new";
  const entryFee = Number(text(form, "entry_fee") || 0);
  const paymentInfo = text(form, "payment_info");
  const startsAt = text(form, "starts_at");
  if (!Number.isInteger(entryFee) || entryFee < 0) fail(path, "এন্ট্রি ফি ঠিক নেই");
  if (entryFee > 0 && !paymentInfo) fail(path, "এন্ট্রি ফি থাকলে টাকা পাঠানোর নম্বর দিন");
  if (!startsAt) fail(path, "শুরুর সময় দিন");
  const format = text(form, "format") === "league" ? "league" : "knockout";
  const maxPlayers = Number(text(form, "max_players"));
  if (format === "league" && maxPlayers > 16) fail(path, "লিগে সর্বোচ্চ ১৬ জন রাখা যায়");

  const { data, error } = await supabase
    .from("tournaments")
    .insert({
      host_id: user.id,
      title: text(form, "title"),
      format,
      description: text(form, "description"),
      prize: text(form, "prize"),
      entry_fee: entryFee,
      payment_info: entryFee > 0 ? paymentInfo : "",
      max_players: maxPlayers,
      // The form's time is Bangladesh local time.
      starts_at: new Date(`${startsAt}:00+06:00`).toISOString(),
    })
    .select("id")
    .single();
  if (error) fail(path, error.message);
  redirect(`/tournaments/${data.id}`);
}

async function callRpc(path: string, fn: string, args: Record<string, unknown>) {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) fail(path, error.message);
  revalidatePath(path);
  redirect(path);
}

export async function joinTournament(form: FormData) {
  const id = text(form, "tournament_id");
  await callRpc(`/tournaments/${id}`, "join_tournament", {
    p_tournament: id,
    p_payment_ref: text(form, "payment_ref"),
  });
}

export async function confirmRegistration(form: FormData) {
  await callRpc(`/tournaments/${text(form, "tournament_id")}`, "confirm_registration", {
    p_registration: text(form, "registration_id"),
    p_ok: text(form, "ok") === "yes",
  });
}

export async function startTournament(form: FormData) {
  const id = text(form, "tournament_id");
  await callRpc(`/tournaments/${id}`, "start_tournament", { p_tournament: id });
}

export async function reviewTournament(form: FormData) {
  await callRpc("/admin", "review_tournament", {
    p_tournament: text(form, "tournament_id"),
    p_approve: text(form, "decision") === "approve",
    p_note: text(form, "note"),
  });
}

export async function resolveMatch(form: FormData) {
  const id = text(form, "match_id");
  await callRpc(`/matches/${id}`, "resolve_match", {
    p_match: id,
    p_score1: Number(text(form, "score1")),
    p_score2: Number(text(form, "score2")),
  });
}

export async function createFriendly(form: FormData) {
  await callRpc("/friendlies", "create_friendly", { p_note: text(form, "note") });
}

export async function friendlyAction(form: FormData) {
  const fn = { accept: "accept_friendly", cancel: "cancel_friendly", confirm: "confirm_friendly" }[text(form, "do")];
  if (!fn) fail("/friendlies", "অজানা কাজ");
  await callRpc("/friendlies", fn, { p_friendly: text(form, "friendly_id") });
}

export async function reportFriendly(form: FormData) {
  await callRpc("/friendlies", "report_friendly", {
    p_friendly: text(form, "friendly_id"),
    p_score_creator: Number(text(form, "score_creator")),
    p_score_opponent: Number(text(form, "score_opponent")),
  });
}

function done(path: string, message: string): never {
  revalidatePath(path);
  redirect(`${path}?notice=${encodeURIComponent(message)}`);
}

export async function sendContact(form: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const name = text(form, "name");
  const contact = text(form, "contact");
  const message = text(form, "message");
  if (!name || contact.length < 3 || message.length < 5) {
    fail("/contact", "নাম, যোগাযোগের নম্বর বা ইমেইল, আর বার্তা তিনটাই লিখুন");
  }
  const { error } = await supabase.from("contact_messages").insert({ sender_id: user?.id ?? null, name, contact, message });
  if (error) fail("/contact", "বার্তা পাঠানো যায়নি। লেখা খুব বড় হলে ছোট করে আবার চেষ্টা করুন");
  done("/contact", "বার্তা পৌঁছেছে। আপনার দেওয়া নম্বর বা ইমেইলে উত্তর দেওয়া হবে");
}

export async function placeCoinOrder(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("place_coin_order", {
    p_package: text(form, "package_id"),
    p_payment_ref: text(form, "payment_ref"),
  });
  if (error) fail("/shop", text(form, "package_id") ? error.message : "আগে একটা প্যাকেজ বাছুন");
  done("/shop", "অর্ডার জমা হয়েছে। পেমেন্ট যাচাইয়ের পর ডেলিভারির তথ্য এই পেজেই দেখা যাবে");
}

export async function handleCoinOrder(form: FormData) {
  await callRpc("/admin", "handle_coin_order", {
    p_order: text(form, "order_id"),
    p_deliver: text(form, "decision") === "deliver",
    p_note: text(form, "note"),
  });
}

export async function addCoinPackage(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("coin_packages").insert({
    title: text(form, "title"),
    coins: Number(text(form, "coins")),
    price: Number(text(form, "price")),
  });
  if (error) fail("/admin", "প্যাকেজ যোগ হয়নি। নাম, কয়েন সংখ্যা আর দাম ঠিক আছে কি না দেখুন");
  revalidatePath("/shop");
  done("/admin", "প্যাকেজ যোগ হয়েছে");
}

export async function toggleCoinPackage(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("coin_packages")
    .update({ is_active: text(form, "active") === "yes" })
    .eq("id", text(form, "package_id"));
  if (error) fail("/admin", error.message);
  revalidatePath("/shop");
  done("/admin", "প্যাকেজ আপডেট হয়েছে");
}

export async function saveShopSettings(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("shop_settings")
    .update({ payment_info: text(form, "payment_info"), delivery_info: text(form, "delivery_info") })
    .eq("id", true);
  if (error) fail("/admin", error.message);
  revalidatePath("/shop");
  done("/admin", "দোকানের তথ্য সেভ হয়েছে");
}
