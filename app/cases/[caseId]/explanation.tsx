"use client";

import { useState } from "react";

/** Explains one option in plain Bangla when someone asks for it. */
export function Explanation({ proposalId }: { proposalId: string }) {
  const [answer, setAnswer] = useState<{ explanationBn: string; source: "ai" | "template" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function load() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/proposals/${proposalId}/explain`, { method: "POST" });
      if (response.ok) setAnswer(await response.json());
      else setFailed(true);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  if (answer) {
    return (
      <div role="status" className="mt-4 rounded-lg bg-stone-100 p-4">
        <p className="break-words whitespace-pre-line">{answer.explanationBn}</p>
        {answer.source === "ai" && (
          <p className="mt-2 text-sm text-stone-600">
            লেখাটি এআই-এর। সম্পত্তি ও টাকার হিসাব অ্যাপ মিলিয়ে দেখেছে।
          </p>
        )}
      </div>
    );
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={load}
        className="mt-3 min-h-12 w-full rounded-lg border border-emerald-700 px-4 text-emerald-800 disabled:opacity-60">
        {busy ? "লেখা হচ্ছে…" : "সহজ ভাষায় বুঝিয়ে দিন"}
      </button>
      {failed && <p role="alert" className="mt-2 text-red-700">এখন দেখানো যাচ্ছে না। আবার চেষ্টা করুন।</p>}
    </>
  );
}
