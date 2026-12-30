"use client";

import type { Fraction } from "@/lib/shares";
import { useSend } from "./use-send";

export function ConfirmButton({ heirId, share }: { heirId: string; share: Fraction }) {
  const { send, busy, error } = useSend();
  return (
    <div className="mt-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => send(`/api/heirs/${heirId}/confirm`, { shareNum: share.num, shareDen: share.den })}
        className="min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {busy ? "পাঠানো হচ্ছে…" : "আমার অংশ ঠিক আছে"}
      </button>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </div>
  );
}
