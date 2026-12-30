"use client";

import { useState, type FormEvent } from "react";
import {
  calculateShares, checkManualShares, checkPrecheck, type FamilyFacts, type Precheck,
} from "@/lib/shares";
import type { HeirView } from "@/lib/shares/case-view";
import { formatFraction, formatPercent, readNumber } from "@/lib/shares/format";
import { useSend } from "./use-send";

const CHECKS: [keyof Precheck, string][] = [
  ["debtsSettled", "মৃত ব্যক্তির সব দেনা কি শোধ হয়েছে?"],
  ["funeralCostsSettled", "শেষকৃত্যের খরচ কি মেটানো হয়েছে?"],
  ["willSettled", "উইল বা অসিয়ত থাকলে তা কি মেটানো হয়েছে? না থাকলে “হ্যাঁ” দিন।"],
  ["minorHeir", "কোনো উত্তরাধিকারীর বয়স কি ১৮ বছরের কম?"],
  ["ownershipDisputed", "সম্পত্তির মালিকানা নিয়ে কি কোনো বিরোধ আছে?"],
];
const FACTS: [keyof FamilyFacts, string][] = [
  ["muslimFamily", "পরিবারটি কি মুসলিম?"],
  ["livingParentOrGrandparent", "মৃত ব্যক্তির মা, বাবা, দাদা, দাদি, নানা বা নানি কি বেঁচে আছেন?"],
  ["childDiedLeavingChildren", "মৃত ব্যক্তির কোনো সন্তান কি তাঁর আগে মারা গেছেন, যাঁর ছেলেমেয়ে বেঁচে আছে?"],
];

type Answers = Partial<Precheck & FamilyFacts>;

function YesNo({ name, label, value, onChange }: {
  name: string; label: string; value: boolean | undefined; onChange: (value: boolean) => void;
}) {
  return (
    <fieldset className="border-t border-stone-200 py-3">
      <legend className="float-left w-full">{label}</legend>
      <div className="clear-both flex gap-3 pt-2">
        {([[true, "হ্যাঁ"], [false, "না"]] as const).map(([option, text]) => (
          <label
            key={text}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-stone-300 has-checked:border-emerald-700 has-checked:bg-emerald-50"
          >
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const allAnswered = <K extends string>(questions: [K, string][], answers: Partial<Record<K, boolean>>) =>
  questions.every(([key]) => answers[key] !== undefined);

export function ShareForm({ caseId, heirs }: { caseId: string; heirs: HeirView[] }) {
  const { send, busy, error } = useSend();
  const [answers, setAnswers] = useState<Answers>({});
  const [wantsManual, setWantsManual] = useState(false);
  const [expertConfirmed, setExpertConfirmed] = useState(false);
  const [typed, setTyped] = useState<Record<string, { num: string; den: string }>>({});

  const answer = (key: keyof Answers) => (value: boolean) => setAnswers({ ...answers, [key]: value });
  const precheck = allAnswered(CHECKS, answers) ? checkPrecheck(answers as Precheck) : null;
  const ready = precheck?.result === "continue";
  const factsKnown = ready && allAnswered(FACTS, answers);
  const calculated = factsKnown
    ? calculateShares(heirs.map((h) => h.relation), answers as FamilyFacts) : null;
  const manual = factsKnown && (wantsManual || !calculated);

  const typedShares = heirs.map(({ id }) => ({
    num: readNumber(typed[id]?.num ?? "") ?? 0,
    den: readNumber(typed[id]?.den ?? "") ?? 0,
  }));
  const manualShares = checkManualShares(typedShares);
  const allTyped = typedShares.every(({ num, den }) => num > 0 && den > 0);
  const canSave = manual ? manualShares !== null && expertConfirmed : calculated !== null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (precheck?.result === "stop") {
      if (window.confirm("কেসটি বন্ধ হয়ে যাবে। পরে আর চালু করা যাবে না। বন্ধ করবেন?")) {
        // The route stops the case before it looks at the family, so these answers do not matter.
        void send(`/api/cases/${caseId}/shares`, {
          mode: "calculate",
          precheck: {
            muslimFamily: false, livingParentOrGrandparent: false, childDiedLeavingChildren: false, ...answers,
          },
        });
      }
    } else if (manual) {
      void send(`/api/cases/${caseId}/shares`, {
        mode: "manual",
        precheck: { ...answers, expertConfirmed },
        shares: heirs.map(({ id }, i) =>
          ({ heirId: id, shareNum: typedShares[i].num, shareDen: typedShares[i].den })),
      });
    } else {
      void send(`/api/cases/${caseId}/shares`, { mode: "calculate", precheck: answers });
    }
  }

  return (
    <form onSubmit={submit} className="mt-4">
      <h3 className="pb-2 font-semibold">আগে কয়েকটি প্রশ্ন</h3>
      {CHECKS.map(([key, label]) => (
        <YesNo key={key} name={key} label={label} value={answers[key]} onChange={answer(key)} />
      ))}

      {precheck?.result === "wait" && (
        <p role="status" className="rounded-lg bg-amber-50 p-4 text-amber-950">
          আগে দেনা, শেষকৃত্যের খরচ ও উইল বা অসিয়ত মিটিয়ে নিন। তারপর অংশ ঠিক করা যাবে।
        </p>
      )}
      {precheck?.result === "stop" && (
        <div role="status" className="rounded-lg bg-red-50 p-4 text-red-950">
          <p>
            উত্তরাধিকারী নাবালক হলে বা মালিকানা নিয়ে বিরোধ থাকলে এই অ্যাপ দিয়ে ভাগ করা যাবে না।
            একজন আইনজীবীর পরামর্শ নিন।
          </p>
          <button disabled={busy} className="mt-3 min-h-12 w-full rounded-lg bg-red-700 px-4 font-semibold text-white disabled:opacity-60">
            কেসটি বন্ধ করুন
          </button>
        </div>
      )}

      {ready && (
        <>
          <h3 className="pt-4 pb-2 font-semibold">পরিবার সম্পর্কে</h3>
          {FACTS.map(([key, label]) => (
            <YesNo key={key} name={key} label={label} value={answers[key]} onChange={answer(key)} />
          ))}
        </>
      )}

      {calculated && !manual && (
        <div className="rounded-lg bg-stone-100 p-4">
          <h3 className="font-semibold">অ্যাপের হিসাব</h3>
          <ul className="mt-2">
            {heirs.map((heir, i) => (
              <li key={heir.id} className="flex justify-between gap-3">
                <span>{heir.name}</span>
                <span>{formatFraction(calculated[i])} ({formatPercent(calculated[i])})</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm">
            স্ত্রী ১/৮ বা স্বামী ১/৪ পান। বাকি অংশে প্রত্যেক ছেলে মেয়ের দ্বিগুণ পান।
          </p>
        </div>
      )}

      {manual && (
        <div className="rounded-lg bg-stone-100 p-4">
          <h3 className="font-semibold">বিশেষজ্ঞের দেওয়া অংশ লিখুন</h3>
          {!calculated && (
            <p className="mt-1 text-sm">
              এই পরিবারের অংশ অ্যাপ হিসাব করতে পারে না। আইনজীবী বা উত্তরাধিকার বিশেষজ্ঞের কাছ থেকে জেনে লিখুন।
            </p>
          )}
          {heirs.map((heir) => (
            <div key={heir.id} className="mt-3 flex items-center gap-2">
              <span className="min-w-0 flex-1 break-words">{heir.name}</span>
              {(["num", "den"] as const).map((part) => (
                <span key={part} className="flex items-center gap-2">
                  {part === "den" && "/"}
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    aria-label={`${heir.name}: ${part === "num" ? "উপরের সংখ্যা" : "নিচের সংখ্যা"}`}
                    value={typed[heir.id]?.[part] ?? ""}
                    onChange={(e) => setTyped({
                      ...typed,
                      [heir.id]: { ...(typed[heir.id] ?? { num: "", den: "" }), [part]: e.target.value },
                    })}
                    className="h-11 w-16 rounded-lg border border-stone-400 bg-white px-2 text-center"
                  />
                </span>
              ))}
            </div>
          ))}
          {allTyped && (
            <p role="status" className={`mt-3 ${manualShares ? "text-emerald-800" : "text-red-700"}`}>
              {manualShares ? "সবার অংশ যোগ করলে ঠিক ১ হয়।" : "সবার অংশ যোগ করলে ঠিক ১ হতে হবে।"}
            </p>
          )}
          <label className="mt-3 flex items-start gap-3">
            <input type="checkbox" checked={expertConfirmed} className="mt-1 size-5"
              onChange={(e) => setExpertConfirmed(e.target.checked)} />
            একজন বিশেষজ্ঞ এই অংশগুলো দেখে ঠিক আছে বলেছেন।
          </label>
        </div>
      )}

      {calculated && (
        <button type="button" onClick={() => setWantsManual(!wantsManual)}
          className="mt-2 min-h-11 text-emerald-800 underline">
          {wantsManual ? "অ্যাপের হিসাব ব্যবহার করব" : "বিশেষজ্ঞের দেওয়া অংশ নিজে লিখব"}
        </button>
      )}
      {factsKnown && (
        <button disabled={busy || !canSave}
          className="mt-3 min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60">
          {busy ? "সেভ হচ্ছে…" : "অংশ সেভ করুন"}
        </button>
      )}
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    </form>
  );
}
