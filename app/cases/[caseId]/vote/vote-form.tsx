"use client";

import { useId, useState } from "react";
import { useSend } from "../heirs/use-send";

const MAIN = "min-h-12 w-full rounded-lg px-4 font-semibold text-white disabled:opacity-60";
const SECOND = "mt-3 min-h-12 w-full rounded-lg border border-stone-400 px-4";

/** Accept or object. Both ask once more, because a vote cannot be changed. */
export function VoteForm({ proposalId }: { proposalId: string }) {
  const id = useId();
  const { send, busy, error } = useSend();
  const [choice, setChoice] = useState<"accept" | "object" | null>(null);
  const [reason, setReason] = useState("");
  const vote = () => send(`/api/proposals/${proposalId}/vote`, {
    decision: choice, ...(choice === "object" && reason.trim() && { reason }),
  });

  return (
    <section className="mt-6 rounded-lg border-2 border-stone-400 p-4">
      <h2 className="text-xl font-bold">আপনার মত</h2>
      {choice === null && (
        <>
          <p className="mt-1">কারও চাপে সিদ্ধান্ত নেবেন না। দরকার হলে সময় নিন।</p>
          <button type="button" className={`mt-3 bg-emerald-700 ${MAIN}`} onClick={() => setChoice("accept")}>
            আমি মেনে নিচ্ছি
          </button>
          <button type="button" className={SECOND} onClick={() => setChoice("object")}>আমার আপত্তি আছে</button>
        </>
      )}
      {choice === "accept" && (
        <>
          <p className="mt-1">আপনি কি নিশ্চিত? মেনে নেওয়ার পর মত বদলানো যাবে না।</p>
          <button type="button" disabled={busy} onClick={vote} className={`mt-3 bg-emerald-700 ${MAIN}`}>
            {busy ? "পাঠানো হচ্ছে…" : "হ্যাঁ, মেনে নিচ্ছি"}
          </button>
        </>
      )}
      {choice === "object" && (
        <>
          <p className="mt-1">আপত্তি জানালে এই ভাগ বাতিল হবে, আর সবাইকে নতুন রাউন্ডে আবার দাম দিতে হবে।</p>
          <label htmlFor={`${id}-reason`} className="mt-3 block font-semibold">কারণ (না লিখলেও চলবে)</label>
          <textarea id={`${id}-reason`} rows={3} maxLength={500} value={reason} aria-describedby={`${id}-note`}
            className="mt-1 w-full rounded-lg border border-stone-400 bg-white p-3"
            onChange={(e) => setReason(e.target.value)} />
          <p id={`${id}-note`} className="rounded-lg bg-amber-50 p-3 text-amber-950">
            আপনার নাম ও এই কারণ পরিবারের সবাই দেখতে পাবেন। নিজের দেওয়া দাম এখানে লিখবেন না।
          </p>
          <button type="button" disabled={busy} onClick={vote} className={`mt-3 bg-red-700 ${MAIN}`}>
            {busy ? "পাঠানো হচ্ছে…" : "আপত্তি জানান"}
          </button>
        </>
      )}
      {choice !== null && (
        <button type="button" disabled={busy} className={SECOND} onClick={() => setChoice(null)}>ফিরে যান</button>
      )}
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    </section>
  );
}
