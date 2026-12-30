"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { formatNumber, formatTaka } from "@/lib/shares/format";
import { readTaka, takaInWords } from "./taka";

type Item = { id: string; name: string; dagNo: string | null };
type Amounts = Record<string, number>;
const MAIN = "min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60";
const SECOND = "min-h-12 w-full rounded-lg border border-stone-400 px-4";

/**
 * One item at a time, then a review, then one save. What is typed stays only on
 * this screen until it is saved. It is never put in the browser's storage,
 * because family members may share a phone.
 */
export function ValuesForm({ caseId, roundId, assets, saved, previous, canChange }: {
  caseId: string; roundId: string; assets: Item[]; saved: Amounts; previous: Amounts; canChange: boolean;
}) {
  const id = useId();
  const router = useRouter();
  const savedAll = assets.every((a) => saved[a.id] !== undefined);
  const prefilled = !savedAll && Object.keys(previous).length > 0;
  const [step, setStep] = useState<"intro" | "review" | number>(savedAll ? "review" : "intro");
  const [backToReview, setBackToReview] = useState(false);
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(
    Object.entries({ ...previous, ...saved }).map(([asset, amount]) => [asset, formatNumber(amount)])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // Tells screen readers about the new step, and starts it at the top.
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) firstStep.current = false;
    else heading.current?.focus();
  }, [step]);

  const amounts = assets.map((a) => readTaka(typed[a.id] ?? ""));
  const total = amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0);
  const complete = amounts.every((amount) => amount !== null);
  const changed = assets.some((a, i) => saved[a.id] !== amounts[i]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/rounds/${roundId}/valuations`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: assets.map((a, i) => ({ assetId: a.id, amount: amounts[i] })) }),
      });
      if (response.ok) setJustSaved(true);
      else setError((await response.json()).error.message);
      router.refresh();
    } catch {
      setError("সংযোগে সমস্যা হয়েছে। দাম সেভ হয়নি। আবার চেষ্টা করুন।");
    }
    setBusy(false);
  }

  if (step === "intro" && canChange) {
    return (
      <section className="mt-4">
        <div className="space-y-2 rounded-lg bg-emerald-50 p-4">
          <h2 className="font-bold">শুরু করার আগে জেনে নিন</h2>
          <p>প্রতিটি সম্পত্তির দাম <strong>আপনার নিজের কাছে</strong> কত, সেটাই লিখুন। বাজারদরের সমান হতে হবে না।</p>
          <p>আপনার দেওয়া দাম পরিবারের অন্য কেউ বা মধ্যস্থতাকারী এই অ্যাপে দেখতে পান না।</p>
          <p>তবে শেষে কে কী পেলেন, তা দেখে কেউ কেউ আপনার দাম কিছুটা <strong>আন্দাজ</strong> করতে পারেন।</p>
          <p>কেউ চাপ দিলে বা পাশে বসে দেখলে, পরে একা থাকার সময় লিখুন।</p>
        </div>
        {prefilled && (
          <p className="mt-3 rounded-lg bg-amber-50 p-4 text-amber-950">
            সুবিধার জন্য আপনার আগের রাউন্ডের দাম বসানো আছে। <strong>এগুলো এখনো সেভ হয়নি।</strong> না বদলালেও শেষে সেভ করতে হবে।
          </p>
        )}
        <button type="button" className={`mt-4 ${MAIN}`} onClick={() => setStep(0)}>
          {formatNumber(assets.length)}টি সম্পত্তির দাম দিন
        </button>
      </section>
    );
  }

  if (typeof step === "number" && canChange) {
    const asset = assets[step];
    const text = typed[asset.id] ?? "";
    const amount = amounts[step];
    const wrong = text.trim() !== "" && amount === null;
    const next = (event: FormEvent) => {
      event.preventDefault();
      if (amount === null) return;
      const last = step === assets.length - 1;
      setStep(backToReview || last ? "review" : step + 1);
    };
    return (
      <form onSubmit={next} className="mt-4">
        <p className="text-stone-600">
          {formatNumber(assets.length)}টির মধ্যে {formatNumber(step + 1)} নম্বর
        </p>
        <progress value={step + 1} max={assets.length} aria-hidden className="h-2 w-full accent-emerald-700" />
        <h2 ref={heading} tabIndex={-1} className="mt-3 text-xl font-bold break-words outline-none">{asset.name}</h2>
        {asset.dagNo && <p className="text-stone-600">দাগ নম্বর {asset.dagNo}</p>}
        <label htmlFor={`${id}-amount`} className="mt-4 block font-semibold">আপনার কাছে এর দাম কত টাকা?</label>
        <input key={asset.id} id={`${id}-amount`} inputMode="numeric" autoComplete="off" autoFocus value={text}
          placeholder="যেমন: ১৫,০০,০০০" aria-invalid={wrong} aria-describedby={`${id}-words`}
          className="mt-1 min-h-14 w-full rounded-lg border border-stone-400 bg-white px-3 text-2xl"
          onChange={(e) => {
            setTyped({ ...typed, [asset.id]: e.target.value });
            setJustSaved(false);
          }}
          onBlur={() => amount !== null && setTyped({ ...typed, [asset.id]: formatNumber(amount) })} />
        <p id={`${id}-words`} aria-live="polite" className={`mt-2 min-h-7 text-lg ${wrong ? "text-red-700" : ""}`}>
          {wrong ? "শুধু পূর্ণ টাকার সংখ্যা লিখুন।" : amount !== null && takaInWords(amount)}
        </p>
        <p className="text-stone-600">এ পর্যন্ত মোট: {formatTaka(total)}</p>
        <div className="mt-4 space-y-3">
          <button disabled={amount === null} className={MAIN}>
            {backToReview || step === assets.length - 1 ? "সব দাম দেখুন" : "পরেরটি"}
          </button>
          {!backToReview && (
            <button type="button" className={SECOND} onClick={() => setStep(step === 0 ? "intro" : step - 1)}>
              আগেরটি
            </button>
          )}
        </div>
      </form>
    );
  }

  if (!canChange && !savedAll) {
    return <p className="mt-4 rounded-lg bg-stone-100 p-4">এই রাউন্ডে দাম দেওয়ার সময় শেষ।</p>;
  }
  const stored = savedAll && !changed;
  return (
    <section className="mt-4">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">
        {canChange ? "দাম দেখে নিন" : "আপনার দেওয়া দাম"}
      </h2>
      <p role="status" className={`mt-2 rounded-lg p-4 ${stored ? "bg-emerald-50" : "bg-amber-50 text-amber-950"}`}>
        {!canChange
          ? "এই রাউন্ডের দাম আর বদলানো যাবে না।"
          : stored
            ? `✓ ${justSaved ? "আপনার দাম সেভ হয়েছে।" : "এই দামগুলো সেভ করা আছে।"} ভাগ বের করার আগে পর্যন্ত বদলাতে পারবেন।`
            : "এখনো সেভ হয়নি। সব ঠিক থাকলে নিচের বোতামে চাপ দিন।"}
      </p>
      <ul className="mt-3">
        {assets.map((asset, i) => (
          <li key={asset.id} className="flex items-center justify-between gap-3 border-t border-stone-200 py-2">
            <div className="min-w-0">
              <p className="break-words">{asset.name}</p>
              <p className="font-semibold">{amounts[i] === null ? "দাম দেওয়া হয়নি" : takaInWords(amounts[i])}</p>
            </div>
            {canChange && (
              <button type="button" disabled={busy} aria-label={`${asset.name}: দাম বদলান`}
                className="min-h-11 shrink-0 px-2 text-emerald-800 underline"
                onClick={() => { setBackToReview(true); setStep(i); }}>
                বদলান
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="border-t border-stone-400 pt-3 font-bold">মোট: {formatTaka(total)}</p>
      <p className="mt-2 text-sm text-stone-600">এই পেজ শুধু আপনি দেখতে পাচ্ছেন।</p>
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
      {canChange && !stored && (
        <button type="button" disabled={busy || !complete} onClick={save} className={`mt-4 ${MAIN}`}>
          {busy ? "সেভ হচ্ছে…" : "আমার দাম সেভ করুন"}
        </button>
      )}
      {stored && (
        <Link href={`/cases/${caseId}`} className={`mt-4 flex items-center justify-center ${MAIN}`}>কেসে ফিরে যান</Link>
      )}
    </section>
  );
}
