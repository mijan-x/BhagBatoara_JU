"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { createClient } from "./client";
import { isSupabaseConfigured } from "./env";

// Supabase refuses a second listener on a channel with the same name, so each
// use of the hook gets its own.
let channelCount = 0;

/**
 * Reloads the page data when a round or a vote in this case changes. Pass
 * `onChange` to do something else instead. It also runs once on connecting, in
 * case something changed before that.
 *
 * Values are never part of live updates. Use the progress route for those.
 */
export function useRoundUpdates(caseId: string, onChange?: () => void) {
  const router = useRouter();
  const notify = useEffectEvent(() => (onChange ? onChange() : router.refresh()));

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`case-${caseId}-${++channelCount}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rounds", filter: `case_id=eq.${caseId}` },
        () => notify(),
      )
      // Votes have no case_id. The read rules already hide other families' votes.
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "votes" }, () => notify())
      .subscribe((status) => {
        if (status === "SUBSCRIBED") notify();
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [caseId]);
}
