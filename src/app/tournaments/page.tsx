import Link from "next/link";
import { first } from "@/components/Flash";
import { HeaderPhoto } from "@/components/HeaderPhoto";
import { TournamentCard } from "@/components/TournamentCard";
import { createClient, getViewer } from "@/lib/supabase/server";
import { TOURNAMENT_COLUMNS, type Tournament } from "@/lib/types";

export const metadata = { title: "টুর্নামেন্ট" };

const FILTERS = [
  { key: "", label: "সব" },
  { key: "knockout", label: "নকআউট" },
  { key: "league", label: "লিগ" },
  { key: "free", label: "ফ্রি এন্ট্রি" },
];

export default async function TournamentsPage({ searchParams }: PageProps<"/tournaments">) {
  const filter = first((await searchParams).type) ?? "";
  const supabase = await createClient();
  const viewer = await getViewer();
  const { data } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .order("starts_at", { ascending: false })
    .limit(80);
  const all = ((data ?? []) as unknown as Tournament[]).filter((t) =>
    filter === "free" ? t.entry_fee === 0 : filter ? t.format === filter : true,
  );

  const groups = [
    {
      title: "আপনার জমা দেওয়া",
      items: all.filter((t) => t.host_id === viewer?.id && (t.status === "pending" || t.status === "rejected")),
    },
    { title: "নাম লেখানো চলছে", items: all.filter((t) => t.status === "approved") },
    { title: "খেলা চলছে", items: all.filter((t) => t.status === "ongoing") },
    { title: "শেষ হয়েছে", items: all.filter((t) => t.status === "completed") },
  ].filter((g) => g.items.length > 0);

  return (
    <>
      <div className="grid items-end gap-6 md:grid-cols-[1fr_auto]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="display text-5xl">টুর্নামেন্ট</h1>
          <Link href="/tournaments/new" className="btn">
            নিজে হোস্ট করুন
          </Link>
        </div>
        <HeaderPhoto page="tournaments" className="hidden h-44 w-64 md:block" />
      </div>
      <nav aria-label="ফিল্টার" className="mb-8 mt-5 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key ? `/tournaments?type=${f.key}` : "/tournaments"}
            aria-current={filter === f.key ? "true" : undefined}
            className={`rounded px-3 py-1.5 text-sm font-semibold ${
              filter === f.key ? "bg-chalk text-ink" : "shadow-[inset_0_0_0_2px_var(--line)] hover:bg-chalk hover:text-ink"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {groups.length === 0 && <p className="card text-sm">এই ফিল্টারে কোনো টুর্নামেন্ট নেই।</p>}
      {groups.map((g) => (
        <section key={g.title} className="mb-10">
          <h2 className="display mb-4 text-2xl">{g.title}</h2>
          <div className="grid gap-5 md:grid-cols-2">
            {g.items.map((t) => (
              <TournamentCard key={t.id} t={t} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
