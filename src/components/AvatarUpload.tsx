"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const MAX_BYTES = 2 * 1024 * 1024;

/** Upload or remove the user's own card photo. */
export function AvatarUpload({ userId, hasPhoto }: { userId: string; hasPhoto: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  async function save(path: string | null) {
    const supabase = createClient();
    const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", userId);
    if (error) throw error;
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      return setMessage({ error: true, text: "PNG, JPG বা WEBP ছবি দিন" });
    }
    if (file.size > MAX_BYTES) return setMessage({ error: true, text: "ছবি ২ MB-এর কম হতে হবে" });
    setBusy(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/card-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type });
      if (error) throw error;
      await save(path);
      setMessage({ error: false, text: "ছবি বদলেছে" });
      router.refresh();
    } catch (e) {
      setMessage({ error: true, text: e instanceof Error ? e.message : "ছবি আপলোড হয়নি" });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await save(null);
      setMessage({ error: false, text: "ছবি সরানো হয়েছে" });
      router.refresh();
    } catch (e) {
      setMessage({ error: true, text: e instanceof Error ? e.message : "ছবি সরানো যায়নি" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 flex flex-col items-center gap-2 text-sm">
      <div className="flex gap-2">
        <label className={`btn cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-yellow ${busy ? "pointer-events-none opacity-50" : ""}`}>
          {busy ? "আপলোড হচ্ছে" : hasPhoto ? "ছবি বদলান" : "নিজের ছবি দিন"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
        </label>
        {hasPhoto && (
          <button type="button" onClick={remove} disabled={busy} className="btn-ghost">
            সরান
          </button>
        )}
      </div>
      <p className="max-w-64 text-center text-xs text-mute">
        {hasPhoto ? "আপনার ছবি সবাই দেখতে পায়।" : "ছবি না দিলে কার্ডে একজন বিখ্যাত খেলোয়াড়ের ছবি থাকে।"} ২ MB পর্যন্ত।
      </p>
      {message && (
        <p role="status" className={message.error ? "text-card-red" : "text-goal"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
