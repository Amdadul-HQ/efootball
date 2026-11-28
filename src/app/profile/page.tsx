import Link from "next/link";
import { redirect } from "next/navigation";
import { updateProfile } from "@/app/actions";
import { Flash, first } from "@/components/Flash";
import { AvatarUpload } from "@/components/AvatarUpload";
import { PlayerCard } from "@/components/PlayerCard";
import type { PlayerStats } from "@/lib/players";
import { createClient, getViewer } from "@/lib/supabase/server";

export const metadata = { title: "প্রোফাইল" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const params = await searchParams;
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const supabase = await createClient();
  const { data } = await supabase.rpc("player_stats", { p_username: viewer.username });
  const stats = (data as PlayerStats[] | null)?.[0];

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[auto_1fr]">
      {stats && (
        <div className="justify-self-center">
          <PlayerCard stats={stats} />
          <AvatarUpload userId={viewer.id} hasPhoto={!!viewer.avatar_path} />
          <Link href={`/players/${encodeURIComponent(viewer.username)}`} className="mt-4 block text-center text-sm font-semibold underline underline-offset-4">
            পুরো ক্যারিয়ার দেখুন
          </Link>
        </div>
      )}
      <div className="max-w-md">
        <h1 className="display text-5xl">প্রোফাইল</h1>
        <p className="mb-6 mt-2 text-mute">আপনার কার্ড সবাই দেখতে পায়। রেটিং আর ফল আসে টুর্নামেন্টের ম্যাচ থেকে।</p>
        <Flash error={first(params.error)} notice={first(params.notice)} />
        <form action={updateProfile} className="card space-y-4 p-6">
          <div>
            <label className="label" htmlFor="username">
              ইউজারনেম
            </label>
            <input id="username" name="username" className="input" required defaultValue={viewer.username} />
          </div>
          <div>
            <label className="label" htmlFor="efootball_id">
              eFootball User ID
            </label>
            <input id="efootball_id" name="efootball_id" className="input" placeholder="যেমন ABCD-123-456-789" defaultValue={viewer.efootball_id ?? ""} />
            <p className="mt-1 text-xs text-mute">টুর্নামেন্টে জয়েন করতে এটা লাগবে। প্রতিপক্ষ এই আইডি দিয়ে আপনাকে গেমে খুঁজে পাবে।</p>
          </div>
          <button className="btn">সেভ করুন</button>
        </form>
      </div>
    </div>
  );
}
