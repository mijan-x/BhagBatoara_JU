"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { acceptInvite } from "./accept";

/** For someone who opens an invite link while already signed in. */
export function AcceptInvite({ token, email }: { token: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join() {
    setBusy(true);
    setError(null);
    const result = await acceptInvite(token);
    if ("next" in result) return window.location.assign(result.next);
    setError(result.error);
    setBusy(false);
  }
  async function switchAccount() {
    setBusy(true);
    await createClient().auth.signOut({ scope: "local" });
    window.location.reload();
  }

  return (
    <section className="mt-6">
      <p>আপনি এই ইমেইলে লগইন করা আছেন:</p>
      <p className="font-semibold break-all">{email}</p>
      <button type="button" disabled={busy} onClick={join}
        className="mt-4 min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60">
        {busy ? "একটু অপেক্ষা করুন…" : "এই অ্যাকাউন্টে যোগ দিন"}
      </button>
      <button type="button" disabled={busy} onClick={switchAccount}
        className="mt-3 min-h-12 w-full rounded-lg border border-stone-400 px-4">
        অন্য অ্যাকাউন্ট ব্যবহার করুন
      </button>
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    </section>
  );
}
