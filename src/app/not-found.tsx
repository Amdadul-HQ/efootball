import Link from "next/link";
import { HeaderPhoto } from "@/components/HeaderPhoto";

export default function NotFound() {
  return (
    <div className="grid items-center gap-8 py-10 md:grid-cols-[1fr_auto]">
      <div>
        <p className="flex items-center gap-3 text-sm font-semibold text-mute">
          <span aria-hidden="true" className="inline-block h-6 w-4 rounded-[2px] bg-yellow" />
          পেজ পাওয়া যায়নি
        </p>
        <h1 className="display mt-3 text-[clamp(3rem,9vw,6rem)]">অফসাইড!</h1>
        <p className="mt-3 max-w-md text-lg text-mute">
          এই লিংকটা মাঠের বাইরে। টুর্নামেন্ট বা ম্যাচটা মুছে ফেলা হয়েছে, অথবা ঠিকানায় ভুল আছে।
        </p>
        <p className="mt-6 flex flex-wrap gap-3">
          <Link href="/" className="btn">
            মাঠে ফিরে যান
          </Link>
          <Link href="/tournaments" className="btn-ghost">
            টুর্নামেন্ট দেখুন
          </Link>
        </p>
      </div>
      <HeaderPhoto page="offside" className="hidden h-72 w-60 md:block" />
    </div>
  );
}
