import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { FormGuide } from "@/components/FormGuide";
import { PenaltyGame } from "@/components/PenaltyGame";
import { ResultsTicker } from "@/components/ResultsTicker";
import { PhotoBanner } from "@/components/PhotoBanner";
import { TournamentCard } from "@/components/TournamentCard";
import { createClient } from "@/lib/supabase/server";
import { tierOf, type PlayerStats } from "@/lib/players";
import { TOURNAMENT_COLUMNS, type Tournament } from "@/lib/types";

const STEPS = [
  { title: "অ্যাকাউন্ট খুলুন", body: "ইমেইল দিয়ে সাইন আপ করে প্রোফাইলে আপনার eFootball User ID বসান।" },
  { title: "টুর্নামেন্টে নাম লেখান", body: "ফ্রি হলে এক ক্লিকে। এন্ট্রি ফি থাকলে হোস্টকে পাঠিয়ে TrxID দিন।" },
  { title: "ম্যাচ খেলুন", body: "প্রতিপক্ষের User ID দিয়ে গেমে Friend Match রুমে খেলুন।" },
  { title: "স্ক্রিনশট সহ রেজাল্ট দিন", body: "দুজনের স্কোর মিললে ম্যাচ নিজে থেকেই কনফার্ম হয়।" },
];

export default async function Home() {
  const supabase = await createClient();
  const [{ data }, { count: openFriendlies }, { data: statData }] = await Promise.all([
    supabase
      .from("tournaments")
      .select(TOURNAMENT_COLUMNS)
      .in("status", ["approved", "ongoing"])
      .order("is_official", { ascending: false })
      .order("starts_at")
      .limit(4),
    supabase.from("friendlies").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabase.rpc("player_stats"),
  ]);
  const top = ((statData ?? []) as PlayerStats[]).filter((p) => p.played > 0).slice(0, 3);
  const tournaments = (data ?? []) as unknown as Tournament[];

  return (
    <>
      <section className="grid items-center gap-10 pb-12 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h1 className="display text-[clamp(2.6rem,7vw,4.6rem)]">রেজাল্ট নিয়ে ঝগড়া নয়, খেলা হোক মাঠের নিয়মে।</h1>
          <p className="mt-5 max-w-xl text-lg text-mute">
            eFootball টুর্নামেন্ট খেলুন বা নিজে হোস্ট করুন। প্রতিটি টুর্নামেন্ট আগে যাচাই হয়, প্রতিটি রেজাল্টের সাথে দুই
            প্লেয়ারের স্ক্রিনশট থাকে, আর টেবিল ও ব্র্যাকেট চোখের সামনে আপডেট হয়।
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/tournaments" className="btn px-5 py-2.5 text-base">
              টুর্নামেন্ট দেখুন
            </Link>
            <Link href="/friendlies" className="btn-ghost px-5 py-2.5 text-base">
              ফ্রেন্ডলি ম্যাচ খুঁজুন
            </Link>
          </div>
        </div>
        <PenaltyGame />
      </section>

      <ResultsTicker />

      <section className="py-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h2 className="display text-3xl">এখন মাঠে</h2>
          <Link href="/tournaments" className="text-sm font-semibold underline underline-offset-4 hover:no-underline">
            সব টুর্নামেন্ট
          </Link>
        </div>
        {tournaments.length === 0 ? (
          <p className="card text-sm">
            এই মুহূর্তে কোনো টুর্নামেন্ট খোলা নেই।{" "}
            <Link href="/tournaments/new" className="font-semibold text-goal underline">
              প্রথমটা আপনি হোস্ট করুন
            </Link>
            ।
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {tournaments.map((t) => (
              <TournamentCard key={t.id} t={t} />
            ))}
          </div>
        )}
      </section>

      {top.length > 0 && (
        <section className="pb-12">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <h2 className="display text-3xl">সেরা তিন</h2>
            <Link href="/leaderboard" className="text-sm font-semibold underline underline-offset-4">
              পুরো র‍্যাঙ্কিং
            </Link>
          </div>
          <ol className="grid gap-3 md:grid-cols-3">
            {top.map((p, i) => {
              const tier = tierOf(p.rating);
              return (
                <li key={p.player_id}>
                  <Link
                    href={`/players/${encodeURIComponent(p.username)}`}
                    className="card flex items-center gap-4 py-4 transition-transform hover:-translate-y-0.5"
                  >
                    <span className="digits w-6 text-3xl text-mute">{i + 1}</span>
                    <span className="relative shrink-0">
                      <Avatar username={p.username} avatarPath={p.avatar_path} color={tier.color} size={52} />
                      <span className="digits absolute -bottom-2 -right-2 grid h-6 min-w-7 place-items-center px-1 text-sm text-ink" style={{ background: tier.color }}>
                        {p.rating}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="display block truncate text-xl">{p.username}</span>
                      <span className="mt-1 block">
                        <FormGuide form={p.form} size="sm" />
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <PhotoBanner />

      <section className="py-12">
        <h2 className="display text-3xl">চার ধাপে মাঠে নামুন</h2>
        <ol className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <span className="display grid size-11 place-items-center rounded-full border-[3px] border-chalk text-xl">{i + 1}</span>
              <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-mute">{step.body}</p>
            </li>
          ))}
        </ol>
        <Link href="/how-it-works" className="mt-6 inline-block text-sm font-semibold underline underline-offset-4 hover:no-underline">
          dispute, এন্ট্রি ফি ও হোস্টিং-এর পুরো নিয়ম পড়ুন
        </Link>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="display text-2xl">এখনই একটা ম্যাচ চান?</h2>
          <p className="mt-2 text-sm text-mute">
            ফ্রেন্ডলি লবিতে {openFriendlies ? `${openFriendlies} জন প্রতিপক্ষ খুঁজছে` : "রিকোয়েস্ট দিলে যে কেউ নিতে পারে"}। রেজাল্ট কোনো
            র‍্যাঙ্কিং-এ ধরা হয় না, তাই চাপ নেই।
          </p>
          <Link href="/friendlies" className="btn mt-4">
            লবিতে যান
          </Link>
        </div>
        <div className="card p-6">
          <h2 className="display text-2xl">নিজের টুর্নামেন্ট চালাতে চান?</h2>
          <p className="mt-2 text-sm text-mute">
            নকআউট বা লিগ, ফ্রি বা এন্ট্রি ফি সহ। ব্র্যাকেট, পয়েন্ট টেবিল আর রেজাল্ট মেলানো সাইট নিজেই করে।
          </p>
          <Link href="/tournaments/new" className="btn mt-4">
            টুর্নামেন্ট জমা দিন
          </Link>
        </div>
      </section>
    </>
  );
}
