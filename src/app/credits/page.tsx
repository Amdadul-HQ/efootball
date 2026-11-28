import { PLAYER_PHOTOS } from "@/lib/photos";

export const metadata = { title: "ছবির ক্রেডিট" };

export default function CreditsPage() {
  return (
    <>
      <h1 className="display text-5xl">ছবির ক্রেডিট</h1>
      <p className="mt-3 max-w-2xl text-mute">
        সাইটের খেলোয়াড়দের ছবিগুলো Wikimedia Commons থেকে নেওয়া, ফ্রি লাইসেন্সে। সাইটে সেগুলো সাদাকালো করা ও কেটে নেওয়া হয়েছে।
        এই খেলোয়াড়রা সাইটের সাথে কোনোভাবে যুক্ত নন এবং সাইটকে সমর্থন করেন না। যারা নিজের ছবি দেননি, তাদের কার্ডে এর একটা ছবি দেখানো হয়।
      </p>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PLAYER_PHOTOS.map((p) => (
          <li key={p.file} className="card flex items-center gap-4 py-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- small thumbnail */}
            <img src={p.file} alt={p.name} className="size-14 shrink-0 object-cover" style={{ objectPosition: p.position }} />
            <span className="min-w-0 text-sm">
              <span className="display block text-xl">{p.name}</span>
              <a href={p.source} target="_blank" rel="noreferrer" className="text-mute underline underline-offset-2">
                {p.credit}, {p.license}
              </a>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
