"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { readScore, sameScore, type ReadScore } from "@/lib/ocr";
import { createClient } from "@/lib/supabase/client";

const MAX_BYTES = 5 * 1024 * 1024;

export function ReportForm(props: {
  matchId: string;
  userId: string;
  name1: string;
  name2: string;
  allowDraw: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [score1, setScore1] = useState("");
  const [score2, setScore2] = useState("");
  // What the screenshot itself says, read on this device as soon as a file is chosen.
  const [read, setRead] = useState<"none" | "reading" | "unreadable" | ReadScore>("none");

  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function onFile(file: File | undefined) {
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return file ? URL.createObjectURL(file) : null;
    });
    if (!file) return setRead("none");
    setRead("reading");
    readScore(file)
      .then((score) => setRead(score ?? "unreadable"))
      .catch(() => setRead("unreadable"));
  }
  const fill = (a: number, b: number) => {
    setScore1(String(a));
    setScore2(String(b));
  };
  const typed = score1 !== "" && score2 !== "";
  const disagrees = typeof read === "object" && typed && !sameScore(read, Number(score1), Number(score2));

  async function submit(form: FormData) {
    const file = form.get("screenshot");
    if (!(file instanceof File) || file.size === 0) {
      return setMessage({ error: true, text: "ম্যাচ শেষের স্ক্রিনশট দিন" });
    }
    if (file.size > MAX_BYTES) {
      return setMessage({ error: true, text: "স্ক্রিনশট ৫ MB-এর কম হতে হবে" });
    }

    setBusy(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${props.userId}/${props.matchId}-${Date.now()}.${ext}`;
      const upload = await supabase.storage.from("screenshots").upload(path, file, { contentType: file.type });
      if (upload.error) throw upload.error;

      const { data, error } = await supabase.rpc("submit_report", {
        p_match: props.matchId,
        p_score1: Number(form.get("score1")),
        p_score2: Number(form.get("score2")),
        p_screenshot: path,
      });
      if (error) throw error;

      setMessage({
        error: data === "disputed",
        text:
          data === "completed"
            ? "দুজনের রেজাল্ট মিলেছে। ম্যাচ কনফার্ম।"
            : data === "disputed"
              ? "প্রতিপক্ষের রেজাল্টের সাথে মেলেনি। হোস্ট বা সাইট ওনার স্ক্রিনশট দেখে সিদ্ধান্ত দেবে।"
              : "রেজাল্ট জমা হয়েছে। প্রতিপক্ষ একই স্কোর দিলে ম্যাচ কনফার্ম হবে।",
      });
      router.refresh();
    } catch (e) {
      setMessage({ error: true, text: e instanceof Error ? e.message : "কিছু একটা ভুল হয়েছে" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form action={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="score1">
            {props.name1}
          </label>
          <input id="score1" name="score1" type="number" min={0} max={99} required className="input" value={score1} onChange={(e) => setScore1(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="score2">
            {props.name2}
          </label>
          <input id="score2" name="score2" type="number" min={0} max={99} required className="input" value={score2} onChange={(e) => setScore2(e.target.value)} />
        </div>
      </div>
      {!props.allowDraw && (
        <p className="text-xs text-mute">নকআউটে ড্র হয় না। পেনাল্টিতে গেলে পেনাল্টিসহ ফাইনাল স্কোর দিন।</p>
      )}
      <div>
        <span className="label">ম্যাচ শেষের স্ক্রিনশট</span>
        <label
          htmlFor="screenshot"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files[0];
            if (!file || !fileRef.current) return;
            const dt = new DataTransfer();
            dt.items.add(file);
            fileRef.current.files = dt.files;
            onFile(file);
          }}
          className={`relative grid min-h-36 cursor-pointer place-items-center overflow-hidden border-2 border-dashed text-center transition-colors has-[:focus-visible]:border-yellow ${
            dragging ? "border-yellow bg-yellow/10" : "border-line hover:border-chalk/60"
          }`}
        >
          {preview ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file */}
              <img src={preview} alt="বাছাই করা স্ক্রিনশট" className="max-h-56 w-full object-contain" />
              {read === "reading" && <span aria-hidden="true" className="scan-line absolute inset-x-0 top-0 h-10" />}
              <span className="absolute bottom-2 right-2 bg-black/70 px-2 py-0.5 text-xs">অন্য ছবি দিতে চাপ দিন</span>
            </>
          ) : (
            <span className="px-4 py-6 text-sm text-mute">
              <span className="block text-base font-semibold text-fg">স্ক্রিনশট এখানে টেনে আনুন, বা চাপ দিয়ে বাছুন</span>
              ফাইনাল স্কোর দেখা যায় এমন ছবি, ৫ MB পর্যন্ত
            </span>
          )}
          <input
            ref={fileRef}
            id="screenshot"
            name="screenshot"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            required
            className="absolute inset-0 -z-10 opacity-0"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
        {read === "reading" && <p className="mt-2 text-xs text-mute">স্ক্রিনশট থেকে স্কোর পড়া হচ্ছে</p>}
        {read === "unreadable" && (
          <p className="mt-2 text-xs text-mute">স্ক্রিনশট থেকে স্কোর পড়া যায়নি। ফাইনাল স্কোর দেখা যায় এমন স্ক্রিনশট দিন, অথবা স্কোর হাতে লিখুন।</p>
        )}
        {typeof read === "object" && (
          <div className="mt-2 text-xs">
            <p className="font-semibold text-goal">
              স্ক্রিনশটে স্কোর পড়া গেছে: বাঁ দিকের দল {read.a}, ডান দিকের দল {read.b}
            </p>
            {read.a !== read.b ? (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-mute">
                স্ক্রিনশটে আপনার দল কোন দিকে, সেই হিসেবে বেছে নিন:
                <button type="button" onClick={() => fill(read.a, read.b)} className="rounded px-2 py-1 font-semibold text-fg shadow-[inset_0_0_0_1.5px_var(--line)]">
                  {props.name1} {read.a} - {read.b} {props.name2}
                </button>
                <button type="button" onClick={() => fill(read.b, read.a)} className="rounded px-2 py-1 font-semibold text-fg shadow-[inset_0_0_0_1.5px_var(--line)]">
                  {props.name1} {read.b} - {read.a} {props.name2}
                </button>
              </p>
            ) : (
              <button type="button" onClick={() => fill(read.a, read.b)} className="mt-1 rounded px-2 py-1 font-semibold shadow-[inset_0_0_0_1.5px_var(--line)]">
                এই স্কোর বসান
              </button>
            )}
            {disagrees && (
              <p className="mt-2 font-semibold text-card-red">
                আপনার লেখা স্কোর স্ক্রিনশটের সাথে মিলছে না। ভুল হলে ঠিক করুন; ঠিক থাকলে জমা দিন, হোস্ট স্ক্রিনশট দেখে নেবে।
              </p>
            )}
          </div>
        )}
      </div>
      <button className="btn" disabled={busy}>
        {busy ? "জমা হচ্ছে..." : "রেজাল্ট জমা দিন"}
      </button>
      {message && (
        <p role="status" className={`text-sm ${message.error ? "text-card-red" : "text-goal"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
