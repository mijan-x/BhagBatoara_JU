"use client";

import { useEffect, useState } from "react";
import { formatNumber } from "@/lib/shares/format";
import { useSend } from "../heirs/use-send";

const BUTTON =
  "mt-3 min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60";

/** Shows who has finished, never any amount, and lets the mediator find the options. */
export function SolvePanel({ roundId, heirs }: { roundId: string; heirs: { id: string; name: string }[] }) {
  const { send, busy, error } = useSend();
  const [finished, setFinished] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const response = await fetch(`/api/rounds/${roundId}/progress`).catch(() => null);
      if (!response?.ok) return;
      const progress: { heirs: { heirId: string; finished: boolean }[] } = await response.json();
      if (active) setFinished(progress.heirs.filter((h) => h.finished).map((h) => h.heirId));
    }
    void load();
    const timer = setInterval(load, 10_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [roundId]);

  const waitingFor = finished && heirs.filter((h) => !finished.includes(h.id));
  return (
    <section className="mt-4 rounded-lg border border-stone-300 p-4">
      <p role="status">
        {!waitingFor
          ? "কারা দাম দিয়েছেন দেখা হচ্ছে…"
          : waitingFor.length > 0
            ? `${formatNumber(heirs.length)} জনের মধ্যে ${formatNumber(finished.length)} জন সব দাম দিয়েছেন। বাকি: ${waitingFor.map((h) => h.name).join(", ")}।`
            : "সবাই সব সম্পত্তির দাম দিয়েছেন।"}
      </p>
      <p className="mt-2 text-sm text-stone-600">ভাগ বের করার পর এই রাউন্ডে আর দাম বদলানো যাবে না।</p>
      <button type="button" disabled={busy || waitingFor?.length !== 0} className={BUTTON}
        onClick={() => send(`/api/rounds/${roundId}/solve`)}>
        {busy ? "হিসাব চলছে…" : "ভাগ বের করুন"}
      </button>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </section>
  );
}

export function VoteButton({ roundId, proposalId }: { roundId: string; proposalId: string }) {
  const { send, busy, error } = useSend();
  return (
    <>
      <button type="button" disabled={busy} className={BUTTON}
        onClick={() => send(`/api/rounds/${roundId}/voting`, { proposalId })}>
        {busy ? "পাঠানো হচ্ছে…" : "এই ভাগটি ভোটে দিন"}
      </button>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </>
  );
}
