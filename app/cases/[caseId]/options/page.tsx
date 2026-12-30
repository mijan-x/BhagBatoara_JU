import Link from "next/link";
import { loadCaseView } from "@/lib/shares/case-view";
import { formatNumber } from "@/lib/shares/format";
import { Explanation } from "../explanation";
import { SolvePanel, VoteButton } from "./actions";
import { LiveUpdates, RefreshSoon } from "./live";
import { loadOptions } from "./load-options";
import { OptionCard } from "./option-card";

const TEXT = {
  highest_value: {
    title: "ভাগ ক: সবচেয়ে বেশি মূল্য",
    note: "যাঁর কাছে যে সম্পত্তির দাম বেশি, যতটা সম্ভব তিনিই সেটি পান।",
  },
  least_cash: {
    title: "ভাগ খ: সবচেয়ে কম নগদ",
    note: "একে অন্যকে সবচেয়ে কম নগদ টাকা দিতে হয়।",
  },
};
const SAME = {
  title: "একটিই ভাগ পাওয়া গেছে",
  note: "এই ভাগে মূল্য সবচেয়ে বেশি এবং নগদ লেনদেনও সবচেয়ে কম।",
};

export default async function OptionsPage({ params }: PageProps<"/cases/[caseId]/options">) {
  const { caseId } = await params;
  const view = await loadCaseView(caseId);
  const { round, options, same } = await loadOptions(view);
  const { heirs, isMediator, ownHeirId } = view;

  const chosen = round?.status === "accepted" ? "✓ সবাই এই ভাগ মেনে নিয়েছেন"
    : round?.status === "voting" ? "এই ভাগের ওপর ভোট চলছে" : null;
  // When both are the same, show the one that is in the vote.
  const shown = same ? [options.find((o) => o.id === round?.voting_proposal_id) ?? options[0]] : options;

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <LiveUpdates caseId={caseId} />
      <Link href={`/cases/${caseId}`} className="inline-flex min-h-11 items-center text-emerald-800 underline">
        কেসে ফিরে যান
      </Link>
      <h1 className="mt-2 text-2xl font-bold">ভাগ তুলনা করুন</h1>
      <p className="mt-1 text-stone-600">
        {view.case.title}{round && `, রাউন্ড ${formatNumber(round.number)}`}
      </p>

      {!round && <p className="mt-4 rounded-lg bg-stone-100 p-4">এখনো কোনো রাউন্ড শুরু হয়নি।</p>}

      {round?.status === "open" && round.number > 1 && (
        <p className="mt-4 rounded-lg bg-amber-50 p-4 text-amber-950">
          আগের ভাগে আপত্তি এসেছে, তাই নতুন রাউন্ড শুরু হয়েছে। আগের দাম ও ভোট আর গণনা হবে না। সবাইকে আবার দাম সেভ করতে হবে।
        </p>
      )}
      {round?.status === "open" && (isMediator ? (
        <SolvePanel key={round.id} roundId={round.id} heirs={heirs.map(({ id, name }) => ({ id, name }))} />
      ) : (
        <div className="mt-4 rounded-lg bg-stone-100 p-4">
          <p>সবাই দাম দেওয়ার পর মধ্যস্থতাকারী ভাগ বের করবেন।</p>
          <Link href={`/cases/${caseId}/values`} className="inline-flex min-h-11 items-center text-emerald-800 underline">
            আমার দাম দিন বা দেখুন
          </Link>
        </div>
      ))}

      {round?.status === "locked" && options.length === 0 && (
        <p role="status" className="mt-4 rounded-lg bg-stone-100 p-4">
          হিসাব চলছে…
          <RefreshSoon />
        </p>
      )}

      {round && shown.map((option) => (
        <OptionCard
          key={option.id}
          option={option}
          ownHeirId={ownHeirId}
          chosen={option.id === round.voting_proposal_id ? chosen : null}
          {...(same ? SAME : TEXT[option.type])}
        >
          <Explanation proposalId={option.id} />
          {isMediator && round.status === "locked" && (
            <VoteButton roundId={round.id} proposalId={option.id} />
          )}
        </OptionCard>
      ))}

      {round?.status === "voting" && (
        <Link href={`/cases/${caseId}/vote`}
          className="mt-5 flex min-h-12 items-center justify-center rounded-lg border border-emerald-700 px-4 font-semibold text-emerald-800">
          ভোটের পাতায় যান
        </Link>
      )}
      {options.length > 0 && (
        <p className="mt-6 text-sm text-stone-600">
          প্রত্যেকের নিজের দেওয়া দাম অনুযায়ী অন্তত ন্যূনতম অংশ রাখা হয়েছে। পূর্ণ টাকায় আনতে নগদের হিসাবে ১ টাকার কম হেরফের হতে পারে।
        </p>
      )}
    </main>
  );
}
