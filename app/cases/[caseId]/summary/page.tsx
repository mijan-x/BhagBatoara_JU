import type { Metadata } from "next";
import Link from "next/link";
import type { Relation } from "@/lib/contracts";
import { loadCaseView } from "@/lib/shares/case-view";
import { formatFraction, formatNumber, formatTaka } from "@/lib/shares/format";
import { formatArea, TYPE_NAME } from "../assets/format";
import { loadOptions } from "../options/load-options";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "চূড়ান্ত সারসংক্ষেপ | ভাগ-বাটোয়ারা" };

const RELATION: Record<Relation, string> = {
  wife: "স্ত্রী", husband: "স্বামী", son: "ছেলে", daughter: "মেয়ে", other: "অন্য আত্মীয়",
};
const EVENT: Record<string, string> = {
  case_created: "কেস খোলা হয়েছে",
  invite_accepted: "উত্তরাধিকারী যোগ দিয়েছেন",
  shares_set: "অংশ ঠিক করা হয়েছে",
  share_confirmed: "নিজের অংশ নিশ্চিত করা হয়েছে",
  property_added: "সম্পত্তি যোগ করা হয়েছে",
  property_changed: "সম্পত্তির তথ্য বদলানো হয়েছে",
  property_confirmed: "সম্পত্তির তথ্য নিশ্চিত করা হয়েছে",
  round_started: "রাউন্ড শুরু হয়েছে",
  options_ready: "দুটি ভাগ বের করা হয়েছে",
  voting_started: "ভোট শুরু হয়েছে",
  vote_accepted: "ভাগ মেনে নেওয়া হয়েছে",
  vote_objected: "আপত্তি জানানো হয়েছে",
  case_agreed: "সবাই একমত হয়েছেন",
};
const dateTime = new Intl.DateTimeFormat("bn-BD", {
  dateStyle: "medium", timeStyle: "short", hourCycle: "h23", timeZone: "Asia/Dhaka",
});
const dateOnly = new Intl.DateTimeFormat("bn-BD", { dateStyle: "long", timeZone: "Asia/Dhaka" });

const cashText = (amount: number) =>
  amount === 0 ? "নেই" : amount > 0 ? `পাবেন ${formatTaka(amount)}` : `দেবেন ${formatTaka(-amount)}`;
const CELL = "border border-stone-400 p-1.5 text-left align-top text-sm break-words sm:p-2 sm:text-base print:text-sm";

export default async function SummaryPage({ params }: PageProps<"/cases/[caseId]/summary">) {
  const { caseId } = await params;
  const view = await loadCaseView(caseId);
  const { supabase, case: family, heirs } = view;
  const { round, options } = await loadOptions(view);
  // Exactly the option that everyone accepted, never the other one.
  const accepted = family.status === "agreed" && round?.status === "accepted"
    ? options.find((o) => o.id === round.voting_proposal_id) : undefined;

  const back = (
    <Link href={`/cases/${caseId}`} className="inline-flex min-h-11 items-center text-emerald-800 underline print:hidden">
      কেসে ফিরে যান
    </Link>
  );
  if (!round || !accepted) {
    return (
      <main className="mx-auto max-w-md px-5 py-8">
        {back}
        <h1 className="mt-2 text-2xl font-bold">চূড়ান্ত সারসংক্ষেপ</h1>
        <p className="mt-4 rounded-lg bg-stone-100 p-4">সব উত্তরাধিকারী একই ভাগ মেনে নিলে এখানে সারসংক্ষেপ দেখা যাবে।</p>
      </main>
    );
  }

  const [assets, events] = await Promise.all([
    supabase.from("assets").select("id, type, name, dag_no, area_decimal").eq("case_id", family.id).order("position"),
    supabase.from("events").select("id, action, created_at").eq("case_id", family.id).order("created_at"),
  ]);
  if (assets.error) throw assets.error;
  if (events.error) throw events.error;
  const agreedAt = events.data.findLast((e) => e.action === "case_agreed")?.created_at;
  // The same step several times in a row becomes one line with a count.
  const history: { id: string; action: string; at: string; count: number }[] = [];
  for (const { id, action, created_at } of events.data) {
    const last = history.at(-1);
    if (last?.action === action) {
      last.count++;
      last.at = created_at;
    } else history.push({ id, action, at: created_at, count: 1 });
  }
  // `owners` is in the same saved order as the items.
  const ownerName = (i: number) => heirs.find((h) => h.id === accepted.owners[i])?.name;

  return (
    <main className="mx-auto max-w-2xl px-5 py-8 print:max-w-none print:p-0 print:text-sm">
      <style>{"@page { size: A4; margin: 16mm; }"}</style>
      {back}
      <h1 className="mt-2 text-2xl font-bold">পারিবারিক সম্পত্তি ভাগের সারসংক্ষেপ</h1>
      <p className="mt-1 break-words">{family.title}</p>
      <p className="text-stone-600">
        রাউন্ড {formatNumber(round.number)}{agreedAt && `, একমত হওয়ার তারিখ: ${dateOnly.format(new Date(agreedAt))}`}
      </p>
      <p className="mt-4 border-2 border-amber-700 bg-amber-50 p-3 font-semibold text-amber-950">
        এটি নিবন্ধিত দলিল নয় এবং আইনি বা ধর্মীয় সিদ্ধান্তও নয়। কাগজপত্র করার আগে একজন আইনজীবীকে দেখান।
      </p>
      <PrintButton />

      <section className="mt-6">
        <h2 className="break-after-avoid text-xl font-bold">কে কী পাবেন</h2>
        <div className="mt-2">
          <table className="w-full border-collapse">
            <thead>
              <tr>{["উত্তরাধিকারী", "আইনি অংশ", "সম্পত্তি", "নগদ"].map((t) => <th key={t} className={`${CELL} bg-stone-100`}>{t}</th>)}</tr>
            </thead>
            <tbody>
              {accepted.rows.map((row, i) => (
                <tr key={row.heirId} className="break-inside-avoid">
                  <td className={CELL}><strong>{row.name}</strong><br />{RELATION[heirs[i].relation]}</td>
                  <td className={CELL}>{heirs[i].share && formatFraction(heirs[i].share)}</td>
                  <td className={CELL}>{row.items.join(", ") || "নেই"}</td>
                  <td className={CELL}>{cashText(row.cash)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2">মোট নগদ লেনদেন: {formatTaka(accepted.totalCash)}। যাঁরা দেবেন আর যাঁরা পাবেন, দুই দিকের টাকা সমান।</p>
      </section>

      <section className="mt-6">
        <h2 className="break-after-avoid text-xl font-bold">সম্পত্তির তালিকা</h2>
        <div className="mt-2">
          <table className="w-full border-collapse">
            <thead>
              <tr>{["সম্পত্তি", "দাগ নম্বর", "পরিমাণ", "কে পাবেন"].map((t) => <th key={t} className={`${CELL} bg-stone-100`}>{t}</th>)}</tr>
            </thead>
            <tbody>
              {assets.data.map((asset, i) => (
                <tr key={asset.id} className="break-inside-avoid">
                  <td className={CELL}><strong>{asset.name}</strong><br />{TYPE_NAME[asset.type]}</td>
                  <td className={CELL}>{asset.dag_no ?? "দেওয়া হয়নি"}</td>
                  <td className={CELL}>{asset.area_decimal === null ? "দেওয়া হয়নি" : formatArea(Number(asset.area_decimal))}</td>
                  <td className={CELL}>{ownerName(i)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="break-after-avoid text-xl font-bold">কীভাবে এই ভাগ হয়েছে</h2>
        <p className="mt-1">
          প্রত্যেক উত্তরাধিকারী গোপনে প্রতিটি সম্পত্তির দাম দিয়েছেন। সেই দাম অনুযায়ী প্রত্যেকে অন্তত নিজের আইনি অংশের সমান পেয়েছেন,
          পূর্ণ টাকায় আনতে ১ টাকার কম হেরফের হতে পারে। কারও দেওয়া দাম এখানে দেখানো হয়নি।
          এই অ্যাপ উত্তরাধিকারী কারা বা সম্পত্তির মালিক কে, তা যাচাই করে না।
        </p>
      </section>

      <section className="mt-6">
        <h2 className="break-after-avoid text-xl font-bold">কাজের ইতিহাস</h2>
        <ul className="mt-2 text-sm">
          {history.map((event) => (
            <li key={event.id} className="flex break-inside-avoid justify-between gap-3 border-t border-stone-200 py-1">
              <span>{EVENT[event.action] ?? "অন্য কাজ"}{event.count > 1 && ` (${formatNumber(event.count)} বার)`}</span>
              <span className="shrink-0 text-stone-600">{dateTime.format(new Date(event.at))}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
