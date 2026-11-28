"use client";

import { useEffect, useState } from "react";
import { readScore, sameScore, type ReadScore } from "@/lib/ocr";

type State = { step: "idle" | "reading" | "failed" } | { step: "done"; score: ReadScore | null };

/**
 * Reads the score off a submitted screenshot on the viewer's own device and
 * says whether it agrees with what the player claimed.
 */
export function ScreenshotCheck({ url, claimed, auto }: { url: string; claimed: [number, number]; auto: boolean }) {
  const [state, setState] = useState<State>({ step: auto ? "reading" : "idle" });

  const run = () => {
    setState({ step: "reading" });
    readScore(url)
      .then((score) => setState({ step: "done", score }))
      .catch(() => setState({ step: "failed" }));
  };
  useEffect(() => {
    if (!auto) return;
    let stale = false;
    readScore(url)
      .then((score) => !stale && setState({ step: "done", score }))
      .catch(() => !stale && setState({ step: "failed" }));
    return () => {
      stale = true;
    };
  }, [auto, url]);

  if (state.step === "idle") {
    return (
      <button type="button" onClick={run} className="text-xs font-semibold underline underline-offset-4">
        স্ক্রিনশট থেকে স্কোর মিলিয়ে দেখুন
      </button>
    );
  }
  if (state.step === "reading") return <span className="text-xs text-mute">স্ক্রিনশট পড়া হচ্ছে</span>;
  if (state.step === "failed") return <span className="text-xs text-mute">স্ক্রিনশট খোলা যায়নি</span>;
  if (state.step !== "done") return null;
  if (!state.score) return <span className="text-xs text-mute">স্ক্রিনশটে স্কোর পড়া যায়নি, নিজে দেখে নিন</span>;

  const agrees = sameScore(state.score, claimed[0], claimed[1]);
  return (
    <span className={`text-xs font-semibold ${agrees ? "text-goal" : "text-card-red"}`}>
      স্ক্রিনশটে পড়া গেছে {state.score.a} - {state.score.b}: {agrees ? "দাবির সাথে মিলেছে" : "দাবির সাথে মেলেনি"}
    </span>
  );
}
