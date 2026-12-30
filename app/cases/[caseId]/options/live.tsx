"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useRoundUpdates } from "@/lib/supabase/use-round-updates";

/** Keeps the page current when the round or a vote changes. */
export function LiveUpdates({ caseId }: { caseId: string }) {
  useRoundUpdates(caseId);
  return null;
}

/** For the moment between locking the round and saving the options. */
export function RefreshSoon() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
