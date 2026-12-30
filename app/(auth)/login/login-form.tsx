"use client";

import { useId, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { acceptInvite } from "./accept";

const BOX = "mt-1 min-h-12 w-full rounded-lg border border-stone-400 bg-white px-3";
const MESSAGE: Record<string, string> = {
  invalid_credentials: "ইমেইল বা পাসওয়ার্ড মিলছে না।",
  user_already_exists: "এই ইমেইলে অ্যাকাউন্ট আছে। লগইন করুন।",
  email_exists: "এই ইমেইলে অ্যাকাউন্ট আছে। লগইন করুন।",
  weak_password: "আরও শক্ত পাসওয়ার্ড দিন।",
  email_address_invalid: "ইমেইল ঠিকানাটি ঠিক নেই।",
  email_not_confirmed: "আগে ইমেইলে পাঠানো লিংকে চাপ দিন।",
  over_request_rate_limit: "অনেকবার চেষ্টা করা হয়েছে। একটু পরে আবার চেষ্টা করুন।",
  over_email_send_rate_limit: "এখন ইমেইল পাঠানো যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।",
};

export function LoginForm({ token }: { token: string | null }) {
  const id = useId();
  // Someone with an invite is usually new here.
  const [isNew, setIsNew] = useState(token !== null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { auth } = createClient();
      const { data, error: failed } = isNew
        ? await auth.signUp({ email, password, options: { emailRedirectTo: window.location.href } })
        : await auth.signInWithPassword({ email, password });
      if (failed) {
        setError(MESSAGE[failed.code ?? ""] ?? "এখন লগইন করা যাচ্ছে না। আবার চেষ্টা করুন।");
      } else if (!data.session) {
        // Only when the project asks people to confirm their email.
        setCheckEmail(true);
      } else if (!token) {
        // A full page load, so nothing from an earlier account stays in memory.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        return window.location.assign("/cases");
      } else {
        const result = await acceptInvite(token);
        if ("next" in result) return window.location.assign(result.next);
        setError(result.error);
      }
    } catch {
      setError("সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    }
    setBusy(false);
  }

  if (checkEmail) {
    return (
      <p role="status" className="mt-6 rounded-lg bg-emerald-50 p-4">
        <span className="break-all">{email}</span> ঠিকানায় একটি লিংক পাঠানো হয়েছে। সেটিতে চাপ দিলে আবার এখানে ফিরে আসবেন।
      </p>
    );
  }
  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <h2 className="text-xl font-bold">{isNew ? "নতুন অ্যাকাউন্ট খুলুন" : "লগইন করুন"}</h2>
      <div>
        <label htmlFor={`${id}-email`} className="font-semibold">ইমেইল</label>
        <input id={`${id}-email`} type="email" required autoComplete="email" value={email}
          className={BOX} onChange={(e) => setEmail(e.target.value.trim())} />
      </div>
      <div>
        <label htmlFor={`${id}-password`} className="font-semibold">পাসওয়ার্ড</label>
        <input id={`${id}-password`} type={showPassword ? "text" : "password"} required
          minLength={isNew ? 8 : undefined} autoComplete={isNew ? "new-password" : "current-password"}
          value={password} className={BOX} aria-describedby={isNew ? `${id}-hint` : undefined}
          onChange={(e) => setPassword(e.target.value)} />
        {isNew && <p id={`${id}-hint`} className="mt-1 text-sm text-stone-600">অন্তত ৮টি অক্ষর দিন।</p>}
        <label className="mt-1 flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-5" checked={showPassword}
            onChange={(e) => setShowPassword(e.target.checked)} />
          পাসওয়ার্ড দেখান
        </label>
      </div>
      {isNew && (
        <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
          নিজের ইমেইল দিন। পাসওয়ার্ড পরিবারের কাউকে বলবেন না, তাহলে তিনি আপনার দাম দেখতে পাবেন।
        </p>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy}
        className="min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60">
        {busy ? "একটু অপেক্ষা করুন…" : isNew ? "অ্যাকাউন্ট খুলুন" : "লগইন করুন"}
      </button>
      <button type="button" disabled={busy} className="min-h-11 w-full text-emerald-800 underline"
        onClick={() => { setIsNew(!isNew); setError(null); }}>
        {isNew ? "আগেই অ্যাকাউন্ট আছে? লগইন করুন" : "অ্যাকাউন্ট নেই? নতুন খুলুন"}
      </button>
    </form>
  );
}
