"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

type Watch = { table: "matches" | "tournaments" | "friendlies"; filter?: string };

/** Re-renders the current page whenever one of the watched rows changes. */
export function LiveRefresh({ channel, watch }: { channel: string; watch: Watch[] }) {
  const router = useRouter();
  const key = JSON.stringify(watch);

  useEffect(() => {
    const supabase = createClient();
    const ch = supabase.channel(channel);
    for (const w of JSON.parse(key) as Watch[]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table: w.table, filter: w.filter }, () =>
        router.refresh(),
      );
    }
    ch.subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [channel, key, router]);

  return null;
}
