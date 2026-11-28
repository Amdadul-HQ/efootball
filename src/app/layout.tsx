import type { Metadata } from "next";
import { Anek_Bangla } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { Ball } from "@/components/Ball";
import { StencilDefs } from "@/components/StreetArt";
import { SITE } from "@/lib/site";
import { isConfigured } from "@/lib/supabase/config";
import { tierOf, type PlayerStats } from "@/lib/players";
import { createClient, getViewer } from "@/lib/supabase/server";
import "./globals.css";

const anek = Anek_Bangla({
  variable: "--font-anek",
  subsets: ["bengali", "latin"],
  axes: ["wdth"],
});

// Every page is per-user and live, so pages are allowed to wait for their data
// instead of being validated for an instant static shell.
export const instant = false;

export const metadata: Metadata = {
  title: { default: `${SITE.name} | eFootball টুর্নামেন্ট`, template: `%s | ${SITE.name}` },
  description: SITE.description,
};

const NAV = [
  { href: "/tournaments", label: "টুর্নামেন্ট" },
  { href: "/friendlies", label: "ফ্রেন্ডলি" },
  { href: "/leaderboard", label: "র‍্যাঙ্কিং" },
  { href: "/shop", label: "কয়েন" },
  { href: "/how-it-works", label: "যেভাবে চলে" },
  { href: "/about", label: "আমাদের কথা" },
  { href: "/contact", label: "যোগাযোগ" },
];

// Reads the session, so it streams in behind Suspense instead of blocking the page shell.
async function AccountNav() {
  const viewer = isConfigured ? await getViewer() : null;
  if (!viewer) {
    return isConfigured ? (
      <Link href="/login" className="btn">
        লগইন
      </Link>
    ) : null;
  }
  const supabase = await createClient();
  const { data } = await supabase.rpc("player_stats", { p_username: viewer.username });
  const stats = (data as PlayerStats[] | null)?.[0];
  const tier = stats ? tierOf(stats.rating) : null;
  return (
    <span className="flex items-center gap-4 text-sm">
      {viewer.role === "admin" && (
        <Link href="/admin" className="font-semibold underline underline-offset-4">
          ওনার প্যানেল
        </Link>
      )}
      <Link href="/profile" className="flex items-center gap-2 font-semibold hover:underline" title={tier ? `${tier.name}, রেটিং ${stats?.rating}` : undefined}>
        {stats && tier && (
          <span className="digits grid h-7 min-w-8 place-items-center px-1 text-base text-ink" style={{ background: tier.color }}>
            {stats.rating}
          </span>
        )}
        {viewer.username}
      </Link>
      <form action={signOut}>
        <button className="text-mute hover:text-chalk">লগআউট</button>
      </form>
    </span>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="bn" className={`${anek.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <StencilDefs />
        <header className="mx-auto w-full max-w-6xl px-4 pt-4">
          <div className="flex items-center justify-between gap-4">
            <Link href="/" className="display flex items-center gap-2 text-2xl">
              <Ball size={26} />
              {SITE.name}
            </Link>
            <Suspense>
              <AccountNav />
            </Suspense>
          </div>
          <nav aria-label="প্রধান মেনু" className="-mx-4 mt-3 flex gap-1 overflow-x-auto px-4 pb-3 text-[0.95rem] font-medium">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="shrink-0 rounded px-3 py-1.5 hover:bg-chalk hover:text-ink">
                {item.label}
              </Link>
            ))}
            <Link href="/tournaments/new" className="shrink-0 rounded px-3 py-1.5 underline decoration-2 underline-offset-4 hover:bg-chalk hover:text-ink hover:no-underline">
              হোস্ট করুন
            </Link>
          </nav>
          <div className="chalk" />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">{children}</main>

        <footer className="mx-auto w-full max-w-6xl px-4 pb-10">
          <div className="chalk" />
          <div className="mt-6 flex flex-wrap items-start justify-between gap-6 text-sm text-mute">
            <p className="max-w-sm">
              <span className="display block text-lg text-chalk">{SITE.name}</span>
              {SITE.description} এই সাইট Konami-র সাথে যুক্ত নয়; eFootball তাদের ট্রেডমার্ক।{" "}
              <Link href="/credits" className="underline underline-offset-2 hover:text-chalk">
                ছবির ক্রেডিট
              </Link>
            </p>
            <ul className="grid grid-cols-2 gap-x-8 gap-y-1">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-chalk hover:underline">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </footer>
      </body>
    </html>
  );
}
