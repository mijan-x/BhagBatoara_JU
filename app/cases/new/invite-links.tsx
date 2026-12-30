"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type Invite = { name: string; url: string };

export function InviteLink({ name, url }: Invite) {
  const [note, setNote] = useState("");
  return (
    <li className="rounded-lg border border-stone-300 p-4">
      <h3 className="font-semibold break-words">{name}</h3>
      <input readOnly value={url} aria-label={`${name}: লিংক`} onFocus={(e) => e.target.select()}
        className="mt-2 min-h-11 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 text-sm" />
      <button type="button" aria-label={`${name}: লিংক কপি করুন`}
        className="mt-2 min-h-12 w-full rounded-lg border border-emerald-700 px-4 font-semibold text-emerald-800"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setNote("✓ কপি হয়েছে");
          } catch {
            setNote("কপি করা গেল না। ওপরের লিংকটি চেপে ধরে কপি করুন।");
          }
        }}>
        লিংক কপি করুন
      </button>
      <p role="status" className="mt-1">{note}</p>
    </li>
  );
}

/** The only time these links are shown. The database keeps just a hash of each. */
export function InviteLinks({ caseId, invites }: { caseId: string; invites: Invite[] }) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  return (
    <section className="mt-4">
      <p role="status" className="font-semibold text-emerald-800">✓ কেস তৈরি হয়েছে</p>
      <p className="mt-3 rounded-lg bg-amber-50 p-4 text-amber-950">
        প্রত্যেককে শুধু তাঁর নিজের লিংকটি পাঠান। একজনের লিংক অন্যজন ব্যবহার করলে তিনি ওই জায়গায় ঢুকে যাবেন।
        লিংকগুলো আর দেখানো হবে না, তাই এখনই কপি করে রাখুন।
      </p>
      <ul className="mt-4 space-y-3">
        {invites.map((invite) => <InviteLink key={invite.url} {...invite} />)}
      </ul>
      <label className="mt-6 flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" checked={sent} onChange={(e) => setSent(e.target.checked)} />
        আমি সব লিংক কপি করেছি
      </label>
      <button type="button" disabled={!sent} onClick={() => router.push(`/cases/${caseId}`)}
        className="mt-2 min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60">
        কেসে যান
      </button>
    </section>
  );
}
