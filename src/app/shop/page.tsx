import Link from "next/link";
import { placeCoinOrder } from "@/app/actions";
import { Flash, first } from "@/components/Flash";
import { createClient, getViewer } from "@/lib/supabase/server";
import { formatDate } from "@/lib/types";

export const metadata = { title: "কয়েন" };

type Package = { id: string; title: string; coins: number; price: number };
type Order = {
  id: string;
  title: string;
  coins: number;
  price: number;
  status: "pending" | "delivered" | "rejected";
  delivery_note: string | null;
  created_at: string;
};

const ORDER_STATUS = { pending: "পেমেন্ট যাচাই চলছে", delivered: "ডেলিভারি হয়েছে", rejected: "বাতিল" } as const;
const number = new Intl.NumberFormat("bn-BD");

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const query = await searchParams;
  const supabase = await createClient();
  const viewer = await getViewer();

  const [{ data: pkgData }, { data: settings }, { data: orderData }] = await Promise.all([
    supabase.from("coin_packages").select("id, title, coins, price").eq("is_active", true).order("price"),
    supabase.from("shop_settings").select("payment_info, delivery_info").maybeSingle(),
    viewer
      ? supabase
          .from("coin_orders")
          .select("id, title, coins, price, status, delivery_note, created_at")
          .eq("buyer_id", viewer.id)
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
  ]);
  const packages = (pkgData ?? []) as Package[];
  const orders = (orderData ?? []) as Order[];
  const open = packages.length > 0 && !!settings?.payment_info;

  return (
    <>
      <h1 className="display text-5xl">eFootball কয়েন</h1>
      <p className="mb-8 mt-2 max-w-2xl text-mute">
        প্যাকেজ বাছুন, টাকা পাঠান, TrxID দিন। পেমেন্ট মিলিয়ে দেখার পর ডেলিভারির তথ্য শুধু আপনার অর্ডারে দেখা যাবে। এখানে কখনো
        আপনার গেম অ্যাকাউন্টের পাসওয়ার্ড চাওয়া হয় না।
      </p>
      <Flash error={first(query.error)} notice={first(query.notice)} />

      {!open ? (
        <p className="card text-sm">দোকান এখনো চালু হয়নি। কয়েক দিন পরে আবার দেখুন।</p>
      ) : (
        <form action={placeCoinOrder}>
          <fieldset>
            <legend className="display mb-4 text-2xl">প্যাকেজ বাছুন</legend>
            <div className="grid gap-5 md:grid-cols-2">
              {packages.map((p) => (
                <label key={p.id} className="ticket cursor-pointer has-checked:outline-4 has-checked:outline-yellow">
                  <span className="flex min-w-0 items-center gap-4 p-4">
                    <input type="radio" name="package_id" value={p.id} required className="size-5 accent-[#0a5a37]" />
                    <span className="min-w-0">
                      <span className="display block text-3xl">{number.format(p.coins)} কয়েন</span>
                      <span className="block truncate text-sm text-mute">{p.title}</span>
                    </span>
                  </span>
                  <span className="ticket-stub flex flex-col items-center justify-center p-3 text-center">
                    <span className="display text-3xl text-goal">৳{number.format(p.price)}</span>
                    <span className="text-xs text-mute">দাম</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="card mt-6 max-w-2xl space-y-4 p-6">
            <h2 className="display text-2xl">টাকা পাঠিয়ে অর্ডার দিন</h2>
            <p className="text-sm">
              বাছাই করা প্যাকেজের দাম পাঠান এই নম্বরে: <span className="font-semibold text-goal">{settings?.payment_info}</span>
            </p>
            {settings?.delivery_info && <p className="whitespace-pre-wrap text-sm text-mute">{settings.delivery_info}</p>}
            {viewer ? (
              <div className="flex flex-wrap gap-3">
                <input name="payment_ref" required className="input max-w-xs" placeholder="ট্রানজ্যাকশন আইডি (TrxID)" aria-label="ট্রানজ্যাকশন আইডি" />
                <button className="btn">অর্ডার জমা দিন</button>
              </div>
            ) : (
              <Link href="/login" className="btn">
                অর্ডার দিতে লগইন করুন
              </Link>
            )}
          </div>
        </form>
      )}

      {orders.length > 0 && (
        <section className="mt-12">
          <h2 className="display mb-4 text-2xl">আপনার অর্ডার</h2>
          <ul className="space-y-3">
            {orders.map((o) => (
              <li
                key={o.id}
                className={`card border-l-[6px] ${
                  o.status === "delivered" ? "border-goal" : o.status === "rejected" ? "border-red" : "border-yellow"
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    {number.format(o.coins)} কয়েন <span className="font-normal text-mute">৳{number.format(o.price)}</span>
                  </p>
                  <p className="text-sm font-semibold">{ORDER_STATUS[o.status]}</p>
                </div>
                <p className="text-xs text-mute">{formatDate(o.created_at)}</p>
                {o.delivery_note && (
                  <p className="mt-3 whitespace-pre-wrap bg-black/40 p-3 text-sm">{o.delivery_note}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
