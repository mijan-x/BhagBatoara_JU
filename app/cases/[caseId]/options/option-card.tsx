import type { ReactNode } from "react";
import { formatFraction, formatTaka } from "@/lib/shares/format";
import type { Option } from "./load-options";

export function CashText({ amount }: { amount: number }) {
  if (amount === 0) return <span>নগদ লেনদেন নেই</span>;
  return amount > 0
    ? <span className="text-emerald-800">নগদ পাবেন {formatTaka(amount)}</span>
    : <span className="text-amber-800">নগদ দেবেন {formatTaka(-amount)}</span>;
}

function OwnResult({ own }: { own: NonNullable<Option["own"]> }) {
  const rows: [string, string][] = [
    ["আপনার হিসাবে সব সম্পত্তির দাম", formatTaka(own.total)],
    [`আপনার ন্যূনতম অংশ (${formatFraction(own.share)})`, formatTaka(own.minimum)],
    ["যে সম্পত্তি পাচ্ছেন তার দাম", formatTaka(own.items)],
    [own.cash < 0 ? "নগদ দেবেন" : "নগদ পাবেন", formatTaka(Math.abs(own.cash))],
    ["শেষে আপনার মোট", formatTaka(own.final)],
  ];
  return (
    <div className="mt-4 rounded-lg bg-emerald-50 p-4">
      <h3 className="font-semibold">কেন এতে আপনার অংশ পূরণ হয়</h3>
      <dl className="mt-2 space-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-3">
            <dt>{label}</dt>
            <dd className="ml-auto text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2">
        {own.final > own.minimum
          ? `আপনার দেওয়া দামে, ন্যূনতম অংশের চেয়ে ${formatTaka(own.final - own.minimum)} বেশি।`
          : "আপনার দেওয়া দামে, ঠিক ন্যূনতম অংশের সমান।"}
      </p>
      <p className="mt-2 text-sm">এই হিসাব শুধু আপনি দেখতে পাচ্ছেন।</p>
    </div>
  );
}

export function OptionCard({ option, title, note, chosen, ownHeirId, children }: {
  option: Option;
  title: string;
  note: string;
  chosen: string | null;
  ownHeirId: string | null;
  children?: ReactNode;
}) {
  return (
    <article className={`mt-5 rounded-lg border p-4 ${chosen ? "border-2 border-emerald-700" : "border-stone-300"}`}>
      {chosen && <p className="mb-1 font-semibold text-emerald-800">{chosen}</p>}
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-1 text-stone-600">{note}</p>
      <ul className="mt-3">
        {option.rows.map((row) => (
          <li key={row.heirId} className="border-t border-stone-200 py-3">
            <p className="font-semibold break-words">{row.name}{row.heirId === ownHeirId && " (আপনি)"}</p>
            <p className="break-words">{row.items.length > 0 ? row.items.join(", ") : "কোনো সম্পত্তি নয়"}</p>
            <p><CashText amount={row.cash} /></p>
          </li>
        ))}
      </ul>
      <p className="border-t border-stone-200 pt-3">মোট নগদ লেনদেন: {formatTaka(option.totalCash)}</p>
      {option.own && <OwnResult own={option.own} />}
      {children}
    </article>
  );
}
