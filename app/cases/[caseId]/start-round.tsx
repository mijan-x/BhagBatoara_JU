"use client";

import { useSend } from "./heirs/use-send";

export function StartRound({ caseId }: { caseId: string }) {
  const { send, busy, error } = useSend();
  return (
    <>
      <p className="mt-2 text-sm">শুরু করার পর অংশ বা সম্পত্তি আর বদলানো যাবে না।</p>
      <button type="button" disabled={busy} onClick={() => send(`/api/cases/${caseId}/rounds`)}
        className="mt-3 min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60">
        {busy ? "শুরু হচ্ছে…" : "প্রথম রাউন্ড শুরু করুন"}
      </button>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </>
  );
}
