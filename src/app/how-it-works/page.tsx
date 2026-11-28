import Link from "next/link";
import { HeaderPhoto } from "@/components/HeaderPhoto";

export const metadata = { title: "যেভাবে চলে" };

const PLAYER = [
  { title: "অ্যাকাউন্ট ও User ID", body: "সাইন আপ করে প্রোফাইলে আপনার eFootball User ID দিন। এটা ছাড়া জয়েন করা যায় না, কারণ প্রতিপক্ষ এই আইডি দিয়েই আপনাকে গেমে খুঁজবে।" },
  { title: "নাম লেখানো", body: "ফ্রি টুর্নামেন্টে এক ক্লিকে জায়গা পাকা। এন্ট্রি ফি থাকলে হোস্টের নম্বরে টাকা পাঠিয়ে TrxID দিন; হোস্ট মিলিয়ে দেখে কনফার্ম করে।" },
  { title: "ম্যাচ", body: "টুর্নামেন্ট শুরু হলে আপনার ম্যাচ ব্র্যাকেট বা ফিক্সচারে হলুদ দাগে দেখাবে। ম্যাচ পেজে প্রতিপক্ষের User ID পাবেন; গেমে Friend Match রুমে খেলুন।" },
  { title: "রেজাল্ট", body: "ম্যাচ শেষের স্ক্রিনশট সহ স্কোর জমা দিন। প্রতিপক্ষ একই স্কোর দিলে ম্যাচ সাথে সাথে কনফার্ম, আর টেবিল বা ব্র্যাকেট নিজে থেকে এগোয়।" },
];

const HOST = [
  { title: "টুর্নামেন্ট জমা দিন", body: "নাম, নিয়ম, ফরম্যাট (নকআউট বা লিগ), প্লেয়ার সংখ্যা, প্রাইজ আর এন্ট্রি ফি লিখে জমা দিন।" },
  { title: "রিভিউ", body: "সাইট ওনার দেখে approve করলে টুর্নামেন্ট পাবলিক হয়। বাতিল হলে কারণ আপনাকে জানানো হয়।" },
  { title: "প্লেয়ার কনফার্ম", body: "এন্ট্রি ফি থাকলে প্রতিটি TrxID আপনার ফোনের মেসেজের সাথে মিলিয়ে কনফার্ম বা বাতিল করুন।" },
  { title: "শুরু ও পরিচালনা", body: "শুরু চাপলে সাইট প্লেয়ারদের র‍্যান্ডমভাবে সাজায়। এরপর আপনার কাজ শুধু dispute হলে স্ক্রিনশট দেখে রায় দেওয়া।" },
];

function Sequence({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="mt-6 space-y-6">
      {steps.map((s, i) => (
        <li key={s.title} className="grid grid-cols-[auto_1fr] gap-4">
          <span className="display grid size-11 place-items-center rounded-full border-[3px] border-chalk text-xl">{i + 1}</span>
          <div>
            <h3 className="text-lg font-semibold">{s.title}</h3>
            <p className="mt-1 text-mute">{s.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function HowItWorksPage() {
  return (
    <>
      <div className="grid items-end gap-6 md:grid-cols-[1fr_auto]">
        <div>
          <h1 className="display text-[clamp(2.4rem,6vw,4rem)]">যেভাবে চলে</h1>
          <p className="mt-4 max-w-2xl text-lg text-mute">
            খেলোয়াড় আর হোস্ট, দুই পক্ষের জন্য ধাপগুলো আলাদা। রেজাল্ট নিয়ে দ্বিমত আর টাকার নিয়ম নিচে আলাদা করে লেখা আছে।
          </p>
        </div>
        <HeaderPhoto page="how-it-works" className="hidden h-60 w-56 md:block" />
      </div>

      <div className="grid gap-x-12 gap-y-12 py-12 lg:grid-cols-2">
        <section>
          <h2 className="display text-3xl">আপনি খেলতে চাইলে</h2>
          <Sequence steps={PLAYER} />
        </section>
        <section>
          <h2 className="display text-3xl">আপনি হোস্ট করতে চাইলে</h2>
          <Sequence steps={HOST} />
        </section>
      </div>

      <div className="chalk" />

      <section className="grid gap-5 py-12 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="display text-2xl">দুজনের রেজাল্ট না মিললে</h2>
          <p className="mt-3 text-sm text-mute">
            ম্যাচটা dispute হিসেবে লাল দাগ পায়। দুজনের স্ক্রিনশটই ম্যাচ পেজে সবার জন্য খোলা থাকে। হোস্ট স্ক্রিনশট দেখে ফাইনাল
            স্কোর বসায়। হোস্ট নিজে ওই ম্যাচের খেলোয়াড় হলে রায় দেয় সাইট ওনার। রায় একবার হলে আর বদলায় না, এবং কে রায়
            দিয়েছে তা রেকর্ডে থাকে।
          </p>
          <p className="mt-3 text-sm text-mute">ভুল করে ভুল স্কোর দিয়ে ফেললে রায়ের আগে আবার জমা দিয়ে ঠিক করা যায়।</p>
        </div>
        <div className="card p-6">
          <h2 className="display text-2xl">টাকার নিয়ম</h2>
          <p className="mt-3 text-sm text-mute">
            এন্ট্রি ফি সরাসরি হোস্টের bKash বা Nagad নম্বরে যায়; সাইট কোনো টাকা ধরে রাখে না। আপনার TrxID শুধু হোস্ট আর সাইট
            ওনার দেখতে পায়। প্রাইজ দেওয়ার দায়িত্ব হোস্টের, তাই জয়েন করার আগে টুর্নামেন্টের প্রাইজ আর হোস্টের নাম দেখে নিন।
            হলুদ “অফিসিয়াল” চিহ্ন মানে টুর্নামেন্টটা সাইট ওনার নিজে চালাচ্ছে।
          </p>
        </div>
        <div className="card p-6">
          <h2 className="display text-2xl">নকআউট আর লিগের পার্থক্য</h2>
          <p className="mt-3 text-sm text-mute">
            নকআউটে হারলে বাদ, তাই ড্র হয় না: পেনাল্টিসহ ফাইনাল স্কোর দিতে হয়। প্লেয়ার সংখ্যা ৪, ৮ বা ১৬ না হলে কয়েকজন
            সরাসরি পরের রাউন্ডে যায়। লিগে সবাই সবার সাথে একবার খেলে; জয়ে ৩, ড্রয়ে ১ পয়েন্ট, সমান হলে গোল ব্যবধান দেখা হয়।
          </p>
        </div>
        <div className="card p-6">
          <h2 className="display text-2xl">ফ্রেন্ডলি আর কয়েন</h2>
          <p className="mt-3 text-sm text-mute">
            ফ্রেন্ডলি লবিতে রিকোয়েস্ট দিলে যে কেউ সেটা নিতে পারে; স্কোর দেওয়া ঐচ্ছিক এবং কোনো র‍্যাঙ্কিং-এ ধরা হয় না। কয়েনের
            দোকানে প্যাকেজ বেছে টাকা পাঠিয়ে TrxID দিলে, যাচাইয়ের পর ডেলিভারির তথ্য শুধু আপনার অর্ডারে দেখা যায়। কোথাও আপনার
            গেম অ্যাকাউন্টের পাসওয়ার্ড চাওয়া হয় না।
          </p>
        </div>
      </section>

      <p className="flex flex-wrap gap-3">
        <Link href="/tournaments" className="btn">
          টুর্নামেন্ট দেখুন
        </Link>
        <Link href="/contact" className="btn-ghost">
          প্রশ্ন আছে? লিখুন
        </Link>
      </p>
    </>
  );
}
