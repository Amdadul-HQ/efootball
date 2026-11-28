import Link from "next/link";
import { notFound } from "next/navigation";
import {
  addCoinPackage,
  handleCoinOrder,
  reviewTournament,
  saveShopSettings,
  toggleCoinPackage,
} from "@/app/actions";
import { Flash, first } from "@/components/Flash";
import { createClient, getViewer } from "@/lib/supabase/server";
import {
  FORMAT_LABEL,
  MATCH_COLUMNS,
  TOURNAMENT_COLUMNS,
  formatDate,
  type Match,
  type Tournament,
} from "@/lib/types";

export const metadata = { title: "ওনার প্যানেল" };

type Order = {
  id: string;
  title: string;
  coins: number;
  price: number;
  payment_ref: string;
  created_at: string;
  buyer: { username: string; efootball_id: string | null } | null;
};
type Package = { id: string; title: string; coins: number; price: number; is_active: boolean };
type Message = { id: string; name: string; contact: string; message: string; created_at: string };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const query = await searchParams;
  const viewer = await getViewer();
  if (viewer?.role !== "admin") notFound();

  const supabase = await createClient();
  const [pendingRes, disputedRes, orderRes, packageRes, settingsRes, messageRes] = await Promise.all([
    supabase.from("tournaments").select(TOURNAMENT_COLUMNS).eq("status", "pending").order("created_at"),
    supabase.from("matches").select(MATCH_COLUMNS).eq("status", "disputed"),
    supabase
      .from("coin_orders")
      .select("id, title, coins, price, payment_ref, created_at, buyer:profiles!coin_orders_buyer_id_fkey(username, efootball_id)")
      .eq("status", "pending")
      .order("created_at"),
    supabase.from("coin_packages").select("id, title, coins, price, is_active").order("price"),
    supabase.from("shop_settings").select("payment_info, delivery_info").maybeSingle(),
    supabase.from("contact_messages").select("id, name, contact, message, created_at").order("created_at", { ascending: false }).limit(20),
  ]);
  const pending = (pendingRes.data ?? []) as unknown as Tournament[];
  const disputed = (disputedRes.data ?? []) as unknown as Match[];
  const orders = (orderRes.data ?? []) as unknown as Order[];
  const packages = (packageRes.data ?? []) as Package[];
  const messages = (messageRes.data ?? []) as Message[];
  const settings = settingsRes.data;

  return (
    <>
      <h1 className="display mb-6 text-5xl">ওনার প্যানেল</h1>
      <Flash error={first(query.error)} notice={first(query.notice)} />

      <section className="mb-12">
        <h2 className="display mb-3 text-2xl">রিভিউয়ের অপেক্ষায় টুর্নামেন্ট ({pending.length})</h2>
        {pending.length === 0 && <p className="card text-sm text-mute">নতুন কোনো টুর্নামেন্ট জমা পড়েনি।</p>}
        <div className="space-y-4">
          {pending.map((t) => (
            <article key={t.id} className="card">
              <h3 className="display text-2xl">{t.title}</h3>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
                <dt className="text-mute">হোস্ট</dt>
                <dd>{t.host?.username ?? "?"}</dd>
                <dt className="text-mute">ফরম্যাট</dt>
                <dd>
                  {FORMAT_LABEL[t.format]}, {t.max_players} জন
                </dd>
                <dt className="text-mute">শুরু</dt>
                <dd>{formatDate(t.starts_at)}</dd>
                <dt className="text-mute">এন্ট্রি</dt>
                <dd>{t.entry_fee === 0 ? "ফ্রি" : `৳${t.entry_fee}, পাঠাতে হবে ${t.payment_info}`}</dd>
                <dt className="text-mute">প্রাইজ</dt>
                <dd>{t.prize || "উল্লেখ নেই"}</dd>
              </dl>
              {t.description && <p className="mt-3 whitespace-pre-wrap text-sm text-mute">{t.description}</p>}
              <form action={reviewTournament} className="mt-4 flex flex-wrap gap-3">
                <input type="hidden" name="tournament_id" value={t.id} />
                <input name="note" className="input max-w-xs" placeholder="বাতিল করলে কারণ লিখুন" aria-label="বাতিলের কারণ" />
                <button name="decision" value="approve" className="btn">
                  Approve
                </button>
                <button name="decision" value="reject" className="btn-danger">
                  Reject
                </button>
              </form>
            </article>
          ))}
        </div>
      </section>

      <section className="mb-12">
        <h2 className="display mb-3 text-2xl">Dispute হওয়া ম্যাচ ({disputed.length})</h2>
        {disputed.length === 0 && <p className="card text-sm text-mute">কোনো dispute নেই।</p>}
        <ul className="space-y-2">
          {disputed.map((m) => (
            <li key={m.id}>
              <Link href={`/matches/${m.id}`} className="card block border-l-[6px] border-red text-sm font-semibold hover:translate-x-0.5">
                {m.p1?.username ?? "?"} বনাম {m.p2?.username ?? "?"}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-12">
        <h2 className="display mb-3 text-2xl">কয়েনের অর্ডার ({orders.length})</h2>
        {orders.length === 0 && <p className="card text-sm text-mute">যাচাইয়ের অপেক্ষায় কোনো অর্ডার নেই।</p>}
        <div className="space-y-4">
          {orders.map((o) => (
            <article key={o.id} className="card border-l-[6px] border-yellow">
              <p className="font-semibold">
                {o.coins} কয়েন, ৳{o.price} <span className="font-normal text-mute">({o.title})</span>
              </p>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
                <dt className="text-mute">ক্রেতা</dt>
                <dd>
                  {o.buyer?.username ?? "?"}, User ID {o.buyer?.efootball_id ?? "নেই"}
                </dd>
                <dt className="text-mute">TrxID</dt>
                <dd className="font-semibold">{o.payment_ref}</dd>
                <dt className="text-mute">সময়</dt>
                <dd>{formatDate(o.created_at)}</dd>
              </dl>
              <form action={handleCoinOrder} className="mt-4 space-y-3">
                <input type="hidden" name="order_id" value={o.id} />
                <textarea
                  name="note"
                  rows={2}
                  required
                  className="input"
                  placeholder="ক্রেতা যা দেখবে: ডেলিভারির তথ্য (যেমন গিফট কার্ড কোড), বা বাতিলের কারণ"
                  aria-label="ক্রেতার জন্য নোট"
                />
                <div className="flex gap-3">
                  <button name="decision" value="deliver" className="btn">
                    টাকা পেয়েছি, ডেলিভারি দিলাম
                  </button>
                  <button name="decision" value="reject" className="btn-danger">
                    বাতিল
                  </button>
                </div>
              </form>
            </article>
          ))}
        </div>
      </section>

      <section className="mb-12 grid gap-5 lg:grid-cols-2">
        <div className="card">
          <h2 className="display text-2xl">কয়েন প্যাকেজ</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {packages.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                <span className={p.is_active ? "" : "text-mute line-through"}>
                  {p.coins} কয়েন, ৳{p.price} ({p.title})
                </span>
                <form action={toggleCoinPackage}>
                  <input type="hidden" name="package_id" value={p.id} />
                  <button name="active" value={p.is_active ? "no" : "yes"} className="font-semibold text-goal underline">
                    {p.is_active ? "বন্ধ করুন" : "চালু করুন"}
                  </button>
                </form>
              </li>
            ))}
            {packages.length === 0 && <li className="py-2 text-mute">এখনো কোনো প্যাকেজ নেই।</li>}
          </ul>
          <form action={addCoinPackage} className="mt-4 grid grid-cols-2 gap-3">
            <input name="title" required minLength={2} maxLength={60} className="input col-span-2" placeholder="প্যাকেজের নাম" aria-label="প্যাকেজের নাম" />
            <input name="coins" type="number" min={1} required className="input" placeholder="কয়েন সংখ্যা" aria-label="কয়েন সংখ্যা" />
            <input name="price" type="number" min={1} required className="input" placeholder="দাম (টাকা)" aria-label="দাম" />
            <button className="btn col-span-2">প্যাকেজ যোগ করুন</button>
          </form>
        </div>

        <form action={saveShopSettings} className="card space-y-4">
          <h2 className="display text-2xl">দোকানের তথ্য</h2>
          <div>
            <label className="label" htmlFor="payment_info">
              টাকা পাঠানোর নম্বর
            </label>
            <input id="payment_info" name="payment_info" className="input" defaultValue={settings?.payment_info ?? ""} placeholder="bKash 01XXXXXXXXX (Send Money)" />
            <p className="mt-1 text-xs text-mute">খালি রাখলে দোকান বন্ধ দেখাবে।</p>
          </div>
          <div>
            <label className="label" htmlFor="delivery_info">
              ডেলিভারি কীভাবে হবে (ক্রেতা দেখবে)
            </label>
            <textarea id="delivery_info" name="delivery_info" rows={4} className="input" defaultValue={settings?.delivery_info ?? ""} />
          </div>
          <button className="btn">সেভ করুন</button>
        </form>
      </section>

      <section>
        <h2 className="display mb-3 text-2xl">যোগাযোগের বার্তা</h2>
        {messages.length === 0 && <p className="card text-sm text-mute">কোনো বার্তা আসেনি।</p>}
        <ul className="space-y-3">
          {messages.map((m) => (
            <li key={m.id} className="card text-sm">
              <p className="font-semibold">
                {m.name} <span className="font-normal text-mute">{m.contact}</span>
              </p>
              <p className="text-xs text-mute">{formatDate(m.created_at)}</p>
              <p className="mt-2 whitespace-pre-wrap">{m.message}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
