import Link from "next/link";
import type { Relation } from "@/lib/contracts";
import { loadCaseView } from "@/lib/shares/case-view";
import { formatFraction, formatNumber, formatPercent } from "@/lib/shares/format";
import { ConfirmButton } from "./confirm-button";
import { ShareForm } from "./share-form";

const RELATION: Record<Relation, string> = {
  wife: "স্ত্রী", husband: "স্বামী", son: "ছেলে", daughter: "মেয়ে", other: "অন্য আত্মীয়",
};

export default async function HeirsPage({ params }: PageProps<"/cases/[caseId]/heirs">) {
  const { caseId } = await params;
  const { case: family, heirs, isMediator, ownHeirId } = await loadCaseView(caseId);
  const sharesSet = heirs.every((h) => h.share);
  const waiting = heirs.filter((h) => !h.confirmed).length;
  const canConfirm = family.status === "draft" || family.status === "active";

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <Link href={`/cases/${caseId}`} className="inline-flex min-h-11 items-center text-emerald-800 underline">
        কেসে ফিরে যান
      </Link>
      <h1 className="mt-2 text-2xl font-bold">উত্তরাধিকারী ও অংশ</h1>
      <p className="mt-1 text-stone-600">{family.title}</p>

      {family.status === "stopped" && (
        <p className="mt-4 rounded-lg bg-red-50 p-4 text-red-950">
          কেসটি বন্ধ করা হয়েছে, কারণ কোনো উত্তরাধিকারী নাবালক বা মালিকানা নিয়ে বিরোধ আছে।
          একজন আইনজীবীর পরামর্শ নিন।
        </p>
      )}
      {family.status === "draft" && (
        <p className="mt-4 rounded-lg bg-stone-100 p-4">
          {!sharesSet
            ? "এখনো অংশ ঠিক করা হয়নি।"
            : waiting > 0
              ? `আর ${formatNumber(waiting)} জন নিজের অংশ নিশ্চিত করলে এই ধাপ শেষ।`
              : "সবাই নিজের অংশ নিশ্চিত করেছেন।"}
        </p>
      )}

      <ul className="mt-6 space-y-3">
        {heirs.map((heir) => (
          <li key={heir.id} className="rounded-lg border border-stone-300 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold break-words">
                  {heir.name}{heir.id === ownHeirId && " (আপনি)"}
                </p>
                <p className="text-stone-600">{RELATION[heir.relation]}</p>
              </div>
              {heir.share && (
                <p className="shrink-0 text-right">
                  <span className="block text-xl font-bold">{formatFraction(heir.share)}</span>
                  <span className="text-stone-600">{formatPercent(heir.share)}</span>
                </p>
              )}
            </div>
            {heir.share && (
              <p className={`mt-2 ${heir.confirmed ? "text-emerald-800" : "text-amber-800"}`}>
                {heir.confirmed ? "✓ নিশ্চিত করেছেন" : "এখনো নিশ্চিত করেননি"}
              </p>
            )}
            {heir.id === ownHeirId && heir.share && !heir.confirmed && canConfirm && (
              <ConfirmButton heirId={heir.id} share={heir.share} />
            )}
          </li>
        ))}
      </ul>

      {isMediator && family.status === "draft" && (
        <section className="mt-8">
          {sharesSet ? (
            // The key closes this again after new shares are saved.
            <details key={heirs.map((h) => formatFraction(h.share!)).join()}>
              <summary className="min-h-11 cursor-pointer font-semibold">অংশ বদলান</summary>
              <p className="mt-2">নতুন অংশ সেভ করলে সবাইকে আবার নিশ্চিত করতে হবে।</p>
              <ShareForm caseId={caseId} heirs={heirs} />
            </details>
          ) : (
            <>
              <h2 className="text-xl font-bold">অংশ ঠিক করুন</h2>
              <ShareForm caseId={caseId} heirs={heirs} />
            </>
          )}
        </section>
      )}

      <p className="mt-8 text-sm text-stone-600">
        এই হিসাব আইনি বা ধর্মীয় সিদ্ধান্ত নয়। সন্দেহ থাকলে বিশেষজ্ঞের পরামর্শ নিন।
      </p>
    </main>
  );
}
