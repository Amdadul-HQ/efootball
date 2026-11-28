import Link from "next/link";
import { HeaderPhoto } from "@/components/HeaderPhoto";
import { SITE } from "@/lib/site";

export const metadata = { title: "আমাদের কথা" };

const PROMISES = [
  { title: "আগে যাচাই, পরে পাবলিক", body: "কোনো টুর্নামেন্ট আমাদের রিভিউ ছাড়া সাইটে দেখা যায় না। প্রাইজ, নিয়ম আর এন্ট্রি ফি পরিষ্কার না হলে সেটা ফেরত যায়।" },
  { title: "প্রমাণ ছাড়া রেজাল্ট নয়", body: "প্রতিটি ম্যাচে দুই প্লেয়ারই স্কোর আর স্ক্রিনশট দেয়। না মিললে একজন নিরপেক্ষ মানুষ স্ক্রিনশট দেখে রায় দেয়।" },
  { title: "নিজের ম্যাচে নিজে রেফারি নয়", body: "হোস্ট নিজে যে ম্যাচে খেলছে, তার রায় সে দিতে পারে না। সেটা সাইট ওনারের কাছে আসে।" },
  { title: "সব সিদ্ধান্তের খাতা থাকে", body: "কে কোন টুর্নামেন্ট approve করল, কে কোন পেমেন্ট কনফার্ম করল, কোন ম্যাচের রায় কে দিল, সব লেখা থাকে।" },
];

const NEVER = [
  "আমরা আপনার এন্ট্রি ফি নিজেদের কাছে রাখি না। ফি সরাসরি হোস্টের কাছে যায়।",
  "আমরা গেম অ্যাকাউন্ট কেনাবেচা করি না এবং সাইটে তা করতে দিই না।",
  "আমরা কখনো আপনার গেম অ্যাকাউন্টের পাসওয়ার্ড চাই না।",
  "ম্যাচের ওপর বাজি বা বেটিং এখানে চলে না।",
];

export default function AboutPage() {
  return (
    <>
      <div className="grid items-end gap-6 md:grid-cols-[1fr_auto]">
        <h1 className="display max-w-3xl text-[clamp(2.4rem,6vw,4rem)]">পাড়ার টুর্নামেন্টের মজা, কিন্তু হিসাব পাকা।</h1>
        <HeaderPhoto page="about" className="hidden h-60 w-56 md:block" />
      </div>
      <p className="mt-5 max-w-2xl text-lg text-mute">
        ফেসবুক গ্রুপ আর মেসেঞ্জারে eFootball টুর্নামেন্ট চালাতে গিয়ে একই ঝামেলা বারবার হয়: কে জিতল তা নিয়ে তর্ক, এন্ট্রি
        ফি নিয়ে উধাও হোস্ট, হাতে আঁকা ব্র্যাকেট। {SITE.name} বানানো হয়েছে এই ঝামেলাগুলো সরিয়ে শুধু খেলাটা রাখার জন্য।
      </p>

      <section className="py-12">
        <h2 className="display text-3xl">আমরা যা মেনে চলি</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {PROMISES.map((p) => (
            <div key={p.title} className="card">
              <h3 className="display text-xl">{p.title}</h3>
              <p className="mt-2 text-sm text-mute">{p.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="board p-6 sm:p-8">
        <h2 className="display text-3xl">যা আমরা করি না</h2>
        <ul className="mt-5 space-y-3">
          {NEVER.map((line) => (
            <li key={line} className="flex gap-3">
              <span aria-hidden="true" className="mt-1 h-5 w-3.5 shrink-0 rounded-[2px] bg-red" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-10 flex flex-wrap gap-3">
        <Link href="/how-it-works" className="btn">
          পুরো নিয়ম পড়ুন
        </Link>
        <Link href="/contact" className="btn-ghost">
          আমাদের সাথে কথা বলুন
        </Link>
      </p>
    </>
  );
}
