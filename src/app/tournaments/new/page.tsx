import { redirect } from "next/navigation";
import { createTournament } from "@/app/actions";
import { Flash, first } from "@/components/Flash";
import { getViewer } from "@/lib/supabase/server";

export default async function NewTournamentPage({ searchParams }: PageProps<"/tournaments/new">) {
  const params = await searchParams;
  if (!(await getViewer())) redirect("/login");

  return (
    <div className="card mx-auto max-w-xl">
      <h1 className="text-xl font-bold">টুর্নামেন্ট হোস্ট করুন</h1>
      <p className="mb-4 mt-1 text-sm text-mute">
        জমা দেওয়ার পর সাইট ওনার যাচাই করবে। approve হলে টুর্নামেন্ট সবার জন্য পাবলিক হবে।
      </p>
      <Flash error={first(params.error)} />
      <form action={createTournament} className="space-y-4">
        <div>
          <label className="label" htmlFor="title">
            নাম
          </label>
          <input id="title" name="title" className="input" required minLength={3} maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="description">
            নিয়ম ও বিবরণ
          </label>
          <textarea
            id="description"
            name="description"
            rows={5}
            className="input"
            placeholder="ম্যাচ টাইম, Team Strength লিমিট, Extra Time/Penalty, কখন কোন রাউন্ড..."
          />
        </div>
        <div>
          <label className="label" htmlFor="format">
            ফরম্যাট
          </label>
          <select id="format" name="format" className="input" defaultValue="knockout">
            <option value="knockout">নকআউট: হারলে বাদ, ব্র্যাকেট</option>
            <option value="league">লিগ: সবাই সবার সাথে একবার, পয়েন্ট টেবিল (সর্বোচ্চ ১৬ জন)</option>
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="max_players">
              সর্বোচ্চ প্লেয়ার
            </label>
            <select id="max_players" name="max_players" className="input" defaultValue="8">
              {[4, 8, 16, 32, 64].map((n) => (
                <option key={n} value={n}>
                  {n} জন
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="starts_at">
              শুরুর সময় (বাংলাদেশ সময়)
            </label>
            <input id="starts_at" name="starts_at" type="datetime-local" className="input" required />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="prize">
            প্রাইজ
          </label>
          <input id="prize" name="prize" className="input" placeholder="যেমন ৫০০ টাকা bKash, বা শুধু সম্মান" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="entry_fee">
              এন্ট্রি ফি (টাকা)
            </label>
            <input id="entry_fee" name="entry_fee" type="number" min={0} step={1} defaultValue={0} className="input" />
            <p className="mt-1 text-xs text-mute">০ রাখলে ফ্রি এন্ট্রি।</p>
          </div>
          <div>
            <label className="label" htmlFor="payment_info">
              টাকা পাঠানোর নম্বর
            </label>
            <input id="payment_info" name="payment_info" className="input" placeholder="bKash 01XXXXXXXXX (Send Money)" />
            <p className="mt-1 text-xs text-mute">শুধু এন্ট্রি ফি থাকলে লাগবে।</p>
          </div>
        </div>
        <button className="btn">রিভিউয়ের জন্য জমা দিন</button>
      </form>
    </div>
  );
}
