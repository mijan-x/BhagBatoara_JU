"use client";

import { useState } from "react";
import { InviteLink } from "../new/invite-links";

/** For the mediator, when an heir has not joined and the first link is lost. */
export function NewInvite({ heirId, name }: { heirId: string; name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/heirs/${heirId}/invite`, { method: "POST" });
      const answer = await response.json();
      if (response.ok) setUrl(answer.url);
      else setError(answer.error.message);
    } catch {
      setError("সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    }
    setBusy(false);
  }

  if (url) return <ul className="mt-2"><InviteLink name={name} url={url} /></ul>;
  return (
    <div>
      <button type="button" disabled={busy} onClick={create}
        aria-label={`${name}: নতুন লিংক তৈরি করুন`} className="min-h-11 text-emerald-800 underline">
        {busy ? "তৈরি হচ্ছে…" : "নতুন লিংক তৈরি করুন (আগেরটি বাতিল হবে)"}
      </button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>
  );
}
