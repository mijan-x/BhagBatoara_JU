import type { Metadata } from "next";
import Link from "next/link";
import { loadCaseView } from "@/lib/shares/case-view";
import { formatNumber } from "@/lib/shares/format";
import { AutoRefresh } from "./auto-refresh";
import { NewInvite } from "./new-invite";
import { nextStep } from "./next-step";
import { LiveUpdates } from "./options/live";
import { StartRound } from "./start-round";

export const metadata: Metadata = { title: "কেস | ভাগ-বাটোয়ারা" };

export default async function CaseHomePage({ params }: PageProps<"/cases/[caseId]">) {
  const { caseId } = await params;
  const { supabase, case: family, heirs, isMediator, ownHeirId } = await loadCaseView(caseId);

  const [assets, rounds] = await Promise.all([
    supabase.from("assets").select("id, confirmed").eq("case_id", family.id),
    supabase.from("rounds").select("id, number, status, voting_proposal_id")
      .eq("case_id", family.id).order("number", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (assets.error) throw assets.error;
  if (rounds.error) throw rounds.error;
  const round = rounds.data;

  // Only this heir's own rows, and only how many there are.
  const [values, votes] = await Promise.all([
    round && ownHeirId
      ? supabase.from("valuations").select("asset_id").eq("round_id", round.id).eq("heir_id", ownHeirId)
      : null,
    round?.voting_proposal_id && ownHeirId
      ? supabase.from("votes").select("heir_id").eq("proposal_id", round.voting_proposal_id).eq("heir_id", ownHeirId)
      : null,
  ]);
  if (values?.error) throw values.error;
  if (votes?.error) throw votes.error;

  const unconfirmed = assets.data.filter((a) => !a.confirmed).length;
  const ownHeir = heirs.find((h) => h.id === ownHeirId);
  const step = nextStep({
    status: family.status,
    isMediator,
    heirs: heirs.map((h) => ({ name: h.name, hasShare: h.share !== null, confirmed: h.confirmed })),
    own: ownHeir ? {
      hasShare: ownHeir.share !== null,
      confirmed: ownHeir.confirmed,
      valuesSaved: assets.data.length > 0 && values?.data.length === assets.data.length,
      voted: (votes?.data.length ?? 0) > 0,
    } : null,
    assets: { total: assets.data.length, unconfirmed },
    round,
  });

  const agreed = family.status === "agreed";
  const progress = [
    { label: "অংশ নিশ্চিত করা", done: heirs.every((h) => h.share && h.confirmed), link: "heirs", open: true },
    { label: "সম্পত্তির তালিকা", done: assets.data.length > 0 && unconfirmed === 0, link: "assets", open: true },
    { label: "নিজের দাম দেওয়া", done: agreed || (!!round && round.status !== "open"), link: "values", open: !!round && !isMediator },
    { label: "ভাগ তুলনা করা", done: agreed || round?.status === "voting", link: "options", open: !!round },
    { label: "ভোট", done: agreed, link: "vote", open: agreed || round?.status === "voting" },
  ];

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <LiveUpdates caseId={caseId} />
      <AutoRefresh />
      <Link href="/cases" className="inline-flex min-h-11 items-center text-emerald-800 underline">আমার কেস</Link>
      <h1 className="mt-2 text-2xl font-bold break-words">{family.title}</h1>
      <p className="mt-1 text-stone-600">
        আপনি {isMediator ? "মধ্যস্থতাকারী" : ownHeir?.name}
        {round && `, রাউন্ড ${formatNumber(round.number)}`}
      </p>

      <section className={`mt-5 rounded-lg p-4 ${family.status === "stopped" ? "bg-red-50" : "bg-emerald-50"}`}>
        <h2 className="font-bold">এখন যা করবেন</h2>
        <p className="mt-1">{step.text}</p>
        {step.action === "start_round" ? <StartRound caseId={caseId} /> : step.action && (
          <Link href={`/cases/${caseId}/${step.action.link}`}
            className="mt-3 flex min-h-12 items-center justify-center rounded-lg bg-emerald-700 px-4 font-semibold text-white">
            {step.action.label}
          </Link>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-xl font-bold">ধাপগুলো</h2>
        <ol className="mt-2">
          {progress.map(({ label, done, link, open }, i) => (
            <li key={link} className="flex min-h-12 items-center justify-between gap-3 border-t border-stone-200">
              {open
                ? <Link href={`/cases/${caseId}/${link}`} className="flex min-h-12 items-center text-emerald-800 underline">
                    {formatNumber(i + 1)}. {label}
                  </Link>
                : <span className="text-stone-600">{formatNumber(i + 1)}. {label}</span>}
              <span className={done ? "text-emerald-800" : "text-stone-600"}>{done ? "✓ হয়েছে" : "বাকি"}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-6">
        <h2 className="text-xl font-bold">উত্তরাধিকারী</h2>
        <ul className="mt-2 list-disc pl-6">
          {heirs.map((h) => (
            <li key={h.id} className="break-words">
              {h.name}{h.id === ownHeirId ? " (আপনি)" : !h.joined && " (এখনো যোগ দেননি)"}
              {isMediator && !h.joined && !agreed && family.status !== "stopped" && <NewInvite heirId={h.id} name={h.name} />}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
