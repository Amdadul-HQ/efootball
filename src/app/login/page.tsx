import Link from "next/link";
import { signIn, signUp } from "@/app/actions";
import { Flash, first } from "@/components/Flash";
import { PlayerCard } from "@/components/PlayerCard";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const signup = first(params.mode) === "signup";

  return (
    <div className="mx-auto grid max-w-4xl items-center gap-12 md:grid-cols-[auto_1fr]">
      <div className="hidden flex-col items-center gap-4 md:flex">
        <PlayerCard
          stats={{
            player_id: "preview",
            username: signup ? "আপনার_নাম" : "স্বাগতম",
            efootball_id: "আপনার eFootball ID",
            avatar_path: null,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goals_for: 0,
            goals_against: 0,
            titles: 0,
            rating: 50,
            form: [],
          }}
        />
        <p className="max-w-64 text-center text-sm text-mute">
          সবার শুরু রুকি কার্ড দিয়ে। টুর্নামেন্টে জিতলে রেটিং বাড়ে, কার্ডের রং বদলায়।
        </p>
      </div>
    <div className="card w-full max-w-sm justify-self-center p-6">
      <h1 className="display mb-4 text-4xl">{signup ? "নতুন অ্যাকাউন্ট" : "লগইন"}</h1>
      <Flash error={first(params.error)} notice={first(params.notice)} />
      <form action={signup ? signUp : signIn} className="space-y-4">
        {signup && (
          <div>
            <label className="label" htmlFor="username">
              ইউজারনেম
            </label>
            <input id="username" name="username" className="input" required minLength={3} maxLength={24} />
          </div>
        )}
        <div>
          <label className="label" htmlFor="email">
            ইমেইল
          </label>
          <input id="email" name="email" type="email" className="input" required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">
            পাসওয়ার্ড
          </label>
          <input
            id="password"
            name="password"
            type="password"
            className="input"
            required
            minLength={6}
            autoComplete={signup ? "new-password" : "current-password"}
          />
        </div>
        <button className="btn w-full">{signup ? "অ্যাকাউন্ট খুলুন" : "লগইন"}</button>
      </form>
      <p className="mt-4 text-sm text-mute">
        {signup ? "অ্যাকাউন্ট আছে? " : "অ্যাকাউন্ট নেই? "}
        <Link href={signup ? "/login" : "/login?mode=signup"} className="text-goal">
          {signup ? "লগইন করুন" : "নতুন অ্যাকাউন্ট খুলুন"}
        </Link>
      </p>
    </div>
    </div>
  );
}
