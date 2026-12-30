"use client";

import { useId, useState, type FormEvent } from "react";
import { MAX_HEIRS, RELATIONS, type Relation } from "@/lib/contracts";
import { formatNumber } from "@/lib/shares/format";
import { InviteLinks, type Invite } from "./invite-links";

const BOX = "mt-1 min-h-12 w-full rounded-lg border border-stone-400 bg-white px-3";
const RELATION: Record<Relation, string> = {
  wife: "স্ত্রী", husband: "স্বামী", son: "ছেলে", daughter: "মেয়ে", other: "অন্য আত্মীয়",
};
type HeirRow = { key: number; displayName: string; relation: Relation | "" };

export function NewCaseForm() {
  const id = useId();
  const [title, setTitle] = useState("");
  const [heirs, setHeirs] = useState<HeirRow[]>([0, 1].map((key) => ({ key, displayName: "", relation: "" })));
  const [nextKey, setNextKey] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ caseId: string; invites: Invite[] } | null>(null);

  const change = (key: number, part: Partial<HeirRow>) =>
    setHeirs(heirs.map((heir) => (heir.key === key ? { ...heir, ...part } : heir)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, heirs: heirs.map(({ displayName, relation }) => ({ displayName, relation })) }),
      });
      const answer = await response.json();
      if (!response.ok) throw new Error(answer.error.message);
      setCreated({
        caseId: answer.caseId,
        // The answer lists the invites in the same order as the heirs.
        invites: heirs.map((heir, i) => ({ name: heir.displayName, url: answer.invites[i].url })),
      });
    } catch (failed) {
      setError(failed instanceof Error && /[ঀ-৿]/.test(failed.message)
        ? failed.message : "সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    }
    setBusy(false);
  }

  if (created) return <InviteLinks {...created} />;
  return (
    <form onSubmit={submit} className="mt-4 space-y-6">
      <p className="rounded-lg bg-stone-100 p-4">
        যিনি কেস খোলেন তিনি মধ্যস্থতাকারী। তিনি কারও দাম দেখতে পান না, ভোটও দিতে পারেন না।
      </p>
      <div>
        <label htmlFor={`${id}-title`} className="font-semibold">কেসের নাম</label>
        <input id={`${id}-title`} required maxLength={120} autoComplete="off" value={title}
          placeholder="যেমন: কাল্পনিক পরিবার" className={BOX} onChange={(e) => setTitle(e.target.value)} />
      </div>
      {heirs.map((heir, i) => (
        <fieldset key={heir.key} className="rounded-lg border border-stone-300 p-4">
          <legend className="px-1 font-semibold">উত্তরাধিকারী {formatNumber(i + 1)}</legend>
          <label htmlFor={`${id}-name-${heir.key}`}>নাম</label>
          <input id={`${id}-name-${heir.key}`} required maxLength={80} autoComplete="off"
            value={heir.displayName} className={BOX}
            onChange={(e) => change(heir.key, { displayName: e.target.value })} />
          <label htmlFor={`${id}-relation-${heir.key}`} className="mt-3 block">মৃত ব্যক্তির কে হন?</label>
          <select id={`${id}-relation-${heir.key}`} required value={heir.relation} className={BOX}
            onChange={(e) => change(heir.key, { relation: e.target.value as Relation })}>
            <option value="" disabled>বেছে নিন</option>
            {RELATIONS.map((r) => <option key={r} value={r}>{RELATION[r]}</option>)}
          </select>
          {heirs.length > 1 && (
            <button type="button" className="mt-2 min-h-11 text-red-700 underline"
              aria-label={`উত্তরাধিকারী ${formatNumber(i + 1)} বাদ দিন`}
              onClick={() => setHeirs(heirs.filter(({ key }) => key !== heir.key))}>
              বাদ দিন
            </button>
          )}
        </fieldset>
      ))}
      {heirs.length < MAX_HEIRS ? (
        <button type="button" className="min-h-12 w-full rounded-lg border border-emerald-700 px-4 text-emerald-800"
          onClick={() => {
            setHeirs([...heirs, { key: nextKey, displayName: "", relation: "" }]);
            setNextKey(nextKey + 1);
          }}>
          + আরেকজন যোগ করুন
        </button>
      ) : (
        <p className="text-stone-600">একটি কেসে সর্বোচ্চ {formatNumber(MAX_HEIRS)} জন উত্তরাধিকারী রাখা যায়।</p>
      )}
      <p className="text-stone-600">সব উত্তরাধিকারীর নাম দিন। কেস তৈরির পর নাম যোগ বা বাদ দেওয়া যাবে না।</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy}
        className="min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60">
        {busy ? "তৈরি হচ্ছে…" : "কেস তৈরি করুন"}
      </button>
    </form>
  );
}
