import { sendContact } from "@/app/actions";
import { Flash, first } from "@/components/Flash";
import { SITE } from "@/lib/site";
import { getViewer } from "@/lib/supabase/server";

export const metadata = { title: "যোগাযোগ" };

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const query = await searchParams;
  const viewer = await getViewer();
  const { email, whatsapp, facebook } = SITE.contact;
  const channels = [
    email && { label: "ইমেইল", value: email, href: `mailto:${email}` },
    whatsapp && { label: "WhatsApp", value: whatsapp, href: `https://wa.me/${whatsapp.replace(/\D/g, "")}` },
    facebook && { label: "Facebook", value: "পেজে যান", href: facebook },
  ].filter((c): c is { label: string; value: string; href: string } => Boolean(c));

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <h1 className="display text-[clamp(2.4rem,6vw,4rem)]">যোগাযোগ</h1>
        <p className="mt-4 max-w-md text-lg text-mute">
          হোস্ট প্রাইজ দেয়নি, কোনো রায় ভুল মনে হচ্ছে, অর্ডার আটকে আছে, বা শুধু একটা পরামর্শ আছে: লিখে জানান। টুর্নামেন্ট বা
          অর্ডারের নাম উল্লেখ করলে দ্রুত খুঁজে পাওয়া যায়।
        </p>
        {channels.length > 0 && (
          <dl className="mt-8 space-y-3">
            {channels.map((c) => (
              <div key={c.label} className="flex gap-4">
                <dt className="w-24 text-mute">{c.label}</dt>
                <dd>
                  <a href={c.href} className="font-semibold underline underline-offset-4 hover:no-underline">
                    {c.value}
                  </a>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div>
        <Flash error={first(query.error)} notice={first(query.notice)} />
        <form action={sendContact} className="card space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="name">
                আপনার নাম
              </label>
              <input id="name" name="name" className="input" required maxLength={80} defaultValue={viewer?.username ?? ""} />
            </div>
            <div>
              <label className="label" htmlFor="contact">
                ফোন নম্বর বা ইমেইল
              </label>
              <input id="contact" name="contact" className="input" required minLength={3} maxLength={120} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="message">
              বার্তা
            </label>
            <textarea id="message" name="message" rows={6} className="input" required minLength={5} maxLength={2000} />
          </div>
          <button className="btn">বার্তা পাঠান</button>
        </form>
      </div>
    </div>
  );
}
