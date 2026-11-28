# eFootball টুর্নামেন্ট

eFootball টুর্নামেন্ট হোস্ট ও জয়েন করার সাইট। Next.js + Supabase (ফ্রি প্ল্যান)।

## সেটআপ

1. supabase.com-এ একটা ফ্রি প্রজেক্ট খুলুন।
2. SQL Editor-এ `supabase/schema.sql` ফাইলের পুরোটা একবার চালান।
3. `.env.example` কপি করে `.env.local` বানান, Project Settings → API থেকে URL ও anon key বসান।
4. `pnpm dev` চালিয়ে সাইটে সাইন আপ করুন।
5. নিজেকে ওনার বানাতে SQL Editor-এ চালান:
   `update public.profiles set role = 'admin' where username = 'আপনার_ইউজারনেম';`

Supabase-এর বিল্ট-ইন ইমেইল ঘণ্টায় মাত্র কয়েকটা কনফার্মেশন মেইল পাঠায়। টেস্টের সময়
Authentication → Sign In / Providers → Email-এ "Confirm email" বন্ধ রাখতে পারেন।

## লোকাল ডেভেলপমেন্ট (Docker)

আসল Supabase প্রজেক্ট ছাড়াই পুরো সাইট নিজের Mac-এ চলে। Docker Desktop চালু থাকতে হবে।

- `pnpm db:start` লোকাল Supabase চালু করে (শুধু দরকারি সার্ভিস)। `.env.local`-এ লোকাল URL ও key বসানো আছে।
- `pnpm db:schema` নতুন (খালি) লোকাল ডাটাবেসে স্কিমা বসায়; একবারই লাগে।
- `pnpm dev` সাইট চালায়, `pnpm test:e2e` ডাটাবেসের নিয়মগুলোর টেস্ট চালায়।
- `pnpm db:reset` লোকাল ডাটাবেস মুছে স্কিমা নতুন করে বসায়; এরপর `pnpm db:seed` ডেমো প্লেয়ার, টুর্নামেন্ট, ফ্রেন্ডলি আর কয়েন প্যাকেজ ভরে দেয়। ডেমো ওনারের লগইন `.env.local`-এ `DEMO_OWNER_*` নামে আছে।
- `pnpm db:stop` লোকাল Supabase বন্ধ করে (ডাটা থেকে যায়)।
- লোকালে নিজেকে ওনার বানাতে:
  `docker exec supabase_db_efootball psql -U postgres -c "update public.profiles set role='admin' where username='আপনার_ইউজারনেম'"`

## সাইটের নাম ও যোগাযোগের তথ্য

`src/lib/site.ts`-এ সাইটের নাম, বিবরণ আর যোগাযোগের ইমেইল/WhatsApp/Facebook বসান। খালি রাখা তথ্য Contact পেজে দেখায় না।

## যা আছে

- ইমেইল/পাসওয়ার্ড লগইন, প্রোফাইলে eFootball User ID
- টুর্নামেন্ট জমা → ওনারের approve/reject → পাবলিক
- ফ্রি বা এন্ট্রি ফি সহ জয়েন (ফি সরাসরি হোস্টকে, হোস্ট TrxID দেখে কনফার্ম করে)
- নকআউট ব্র্যাকেট (বাই সহ), লাইভ আপডেট
- দুই প্লেয়ারের স্কোর + স্ক্রিনশট; মিললে অটো-কনফার্ম, না মিললে dispute
- হোস্ট/ওনারের dispute মীমাংসা, সব সিদ্ধান্তের audit log
- লিগ ফরম্যাট (পয়েন্ট টেবিল, ম্যাচ ডে), ফ্রেন্ডলি লবি
- কয়েনের দোকান (প্যাকেজ, TrxID দিয়ে অর্ডার, ওনারের ডেলিভারি নোট), যোগাযোগের ফর্ম
- ল্যান্ডিং, About, যেভাবে চলে, যোগাযোগ পেজ
- টুর্নামেন্ট চ্যাট ("টাচলাইন"): শুধু কনফার্মড প্লেয়ার, হোস্ট ও ওনার; নকআউটে বাদ পড়লে লেখা বন্ধ, টুর্নামেন্ট শেষে চ্যাট বন্ধ
- স্ক্রিনশট থেকে স্কোর পড়া (OCR, `tesseract.js`, ব্যবহারকারীর ব্রাউজারেই চলে): রেজাল্ট ফর্মে স্কোর বসাতে আর ম্যাচ পেজে দাবি মিলিয়ে দেখতে
- নিজে আঁকা স্টেনসিল খেলোয়াড় ও গ্রাফিতি ব্যানার (`src/components/StreetArt.tsx`)

## ব্রাঞ্চ ও কাজের নিয়ম

- `main`: যা লাইভে আছে। সরাসরি push নয়, শুধু `develop` থেকে রিলিজ merge, প্রতিটি রিলিজে একটা ট্যাগ (`v0.1.0` …)।
- `develop`: পরের রিলিজের জন্য জমা হওয়া কাজ।
- নতুন কাজ `develop` থেকে আলাদা ব্রাঞ্চে: `feat/…`, `fix/…`, `chore/…`, `docs/…`, `test/…`; শেষ হলে pull request দিয়ে `develop`-এ।
- commit message: [Conventional Commits](https://www.conventionalcommits.org/) (`feat(scope): …`, `fix: …`)।
- প্রতিটি push আর pull request-এ GitHub Actions টাইপ-চেক আর lint চালায় (`.github/workflows/ci.yml`)। ডাটাবেস টেস্ট (`pnpm test:e2e`) লোকাল Supabase লাগে বলে নিজের মেশিনে চালাতে হয়।
