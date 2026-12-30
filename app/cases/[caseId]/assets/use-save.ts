"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

const FAILED = "সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।";

/** Sends one change, shows its error, and reloads the page data. `save` tells whether it worked. */
export function useSave() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function save(method: "POST" | "PATCH", url: string, body: unknown) {
    setSending(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const answer = await response.json().catch(() => null);
        setError(answer?.error?.message ?? FAILED);
      }
      // After a refusal too: the page may be showing something old.
      startRefresh(() => router.refresh());
      return response.ok;
    } catch {
      setError(FAILED);
      return false;
    } finally {
      setSending(false);
    }
  }
  return { save, busy: sending || refreshing, error };
}
