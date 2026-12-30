import type { Metadata } from "next";
import Link from "next/link";
import { loadCaseView } from "@/lib/shares/case-view";
import { formatNumber } from "@/lib/shares/format";
import { Explanation } from "../explanation";
import { LiveUpdates } from "../options/live";
import { loadOptions } from "../options/load-options";
import { OptionCard } from "../options/option-card";
import { VoteForm } from "./vote-form";

export const metadata: Metadata = { title: "ভোট | ভাগ-বাটোয়ারা" };

export default async function VotePage({ params }: PageProps<"/cases/[caseId]/vote">) {
  const { caseId } = await params;
  const view = await loadCaseView(caseId);
  const { supabase, case: family, heirs, ownHeirId, isMediator } = view;
  const { round, options } = await loadOptions(view);
  const option = options.find((o) => o.id === round?.voting_proposal_id);

  /** Everyone in the case may read votes and reasons. */
  async function votesOf(proposalId: string) {
    const { data, error } = await supabase
      .from("votes").select("heir_id, decision, reason").eq("proposal_id", proposalId);
    if (error) throw error;
    return data;
  }

  let content;
  if (round && option) {
    const votes = await votesOf(option.id);
    const ownVote = votes.find((v) => v.heir_id === ownHeirId);
    const agreed = round.status === "accepted";
    content = (
      <>
        <OptionCard option={option} ownHeirId={ownHeirId}
          title={agreed ? "চূড়ান্ত ভাগ" : "এই ভাগের ওপর ভোট"}
          note={agreed ? "সবাই এই ভাগ মেনে নিয়েছেন।" : "সবাই মেনে নিলে এটি চূড়ান্ত হবে।"}
          chosen={agreed ? "✓ সবাই একমত" : null}>
          <Explanation proposalId={option.id} />
        </OptionCard>
        <section className="mt-6">
          <h2 className="text-xl font-bold">কে কী বলেছেন</h2>
          <ul className="mt-2">
            {heirs.map((heir) => {
              const accepted = votes.some((v) => v.heir_id === heir.id && v.decision === "accept");
              return (
                <li key={heir.id} className="flex min-h-11 items-center justify-between gap-3 border-t border-stone-200">
                  <span className="min-w-0 break-words">{heir.name}{heir.id === ownHeirId && " (আপনি)"}</span>
                  <span className={`shrink-0 ${accepted ? "text-emerald-800" : "text-stone-600"}`}>
                    {accepted ? "✓ মেনে নিয়েছেন" : "এখনো জানাননি"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
        {round.status === "voting" && ownHeirId && !ownVote && <VoteForm key={option.id} proposalId={option.id} />}
        {round.status === "voting" && ownVote && (
          <p role="status" className="mt-6 rounded-lg bg-emerald-50 p-4">✓ আপনি মেনে নিয়েছেন। বাকিদের জন্য অপেক্ষা করুন।</p>
        )}
        {round.status === "voting" && isMediator && (
          <p className="mt-6 rounded-lg bg-stone-100 p-4">মধ্যস্থতাকারী ভোট দিতে পারেন না। উত্তরাধিকারীদের মতের জন্য অপেক্ষা করুন।</p>
        )}
        {agreed && (
          <p className="mt-6 rounded-lg bg-stone-100 p-4">
            এটি নিবন্ধিত দলিল নয়। কাগজপত্র করার জন্য একজন আইনজীবীর কাছে যান।{" "}
            <Link href={`/cases/${caseId}/summary`} className="text-emerald-800 underline">সারসংক্ষেপ দেখুন</Link>
          </p>
        )}
      </>
    );
  } else if (round?.status === "open" && round.number > 1) {
    const last = await supabase
      .from("rounds").select("voting_proposal_id").eq("case_id", family.id).eq("number", round.number - 1).single();
    if (last.error) throw last.error;
    const objection = last.data.voting_proposal_id
      ? (await votesOf(last.data.voting_proposal_id)).find((v) => v.decision === "object") : undefined;
    const name = heirs.find((h) => h.id === objection?.heir_id)?.name;
    content = (
      <section role="status" className="mt-4 rounded-lg bg-amber-50 p-4 text-amber-950">
        <h2 className="font-bold">নতুন রাউন্ড শুরু হয়েছে</h2>
        <p className="mt-1">
          {name ? `আগের ভাগে ${name} আপত্তি জানিয়েছেন।` : "আগের ভাগে আপত্তি এসেছে।"} আগের দাম ও ভোট আর গণনা হবে না।
        </p>
        {objection?.reason && <p className="mt-2 break-words">কারণ: “{objection.reason}”</p>}
        <Link href={`/cases/${caseId}/${ownHeirId ? "values" : "options"}`}
          className="mt-3 flex min-h-12 items-center justify-center rounded-lg bg-emerald-700 px-4 font-semibold text-white">
          {ownHeirId ? "নতুন করে দাম দিন" : "কারা দাম দিয়েছেন দেখুন"}
        </Link>
      </section>
    );
  } else {
    content = <p className="mt-4 rounded-lg bg-stone-100 p-4">এখন কোনো ভোট চলছে না।</p>;
  }

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <LiveUpdates caseId={caseId} />
      <Link href={`/cases/${caseId}`} className="inline-flex min-h-11 items-center text-emerald-800 underline">
        কেসে ফিরে যান
      </Link>
      <h1 className="mt-2 text-2xl font-bold">ভোট</h1>
      <p className="mt-1 text-stone-600">
        {family.title}{round && `, রাউন্ড ${formatNumber(round.number)}`}
      </p>
      {content}
    </main>
  );
}
