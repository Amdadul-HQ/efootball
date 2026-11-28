// Shown for every URL (via the proxy) until the Supabase keys are set.
export default function SetupPage() {
  return (
    <div className="card mx-auto mt-16 max-w-xl">
      <h1 className="text-xl font-bold">Supabase সংযোগ বাকি</h1>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-mute">
        <li>supabase.com-এ একটা ফ্রি প্রজেক্ট খুলুন।</li>
        <li>SQL Editor-এ supabase/schema.sql ফাইলের পুরোটা চালান।</li>
        <li>.env.example কপি করে .env.local বানিয়ে URL ও anon key বসান।</li>
        <li>dev server আবার চালু করুন।</li>
      </ol>
    </div>
  );
}

