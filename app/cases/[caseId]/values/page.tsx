import type { Metadata } from "next";
import Link from "next/link";
import { loadCaseView } from "@/lib/shares/case-view";
import { formatNumber } from "@/lib/shares/format";
import { ValuesForm } from "./values-form";

export const metadata: Metadata = { title: "আমার গোপন দাম | ভাগ-বাটোয়ারা" };

export default async function ValuesPage({ params }: PageProps<"/cases/[caseId]/values">) {
  const { caseId } = await params;
  const { supabase, case: family, ownHeirId } = await loadCaseView(caseId);
  const rounds = await supabase
    .from("rounds").select("id, number, status")
    .eq("case_id", family.id).order("number", { ascending: false }).limit(2);
  if (rounds.error) throw rounds.error;
  const [round, previous] = rounds.data;

  let content;
  if (!ownHeirId) {
    content = <p className="mt-4 rounded-lg bg-stone-100 p-4">শুধু উত্তরাধিকারীরা দাম দেন। মধ্যস্থতাকারী কারও দাম দেখতে পান না।</p>;
  } else if (!round) {
    content = <p className="mt-4 rounded-lg bg-stone-100 p-4">এখনো দাম দেওয়ার সময় হয়নি। মধ্যস্থতাকারী প্রথম রাউন্ড শুরু করবেন।</p>;
  } else {
    // PRIVATE. The access rules also limit this to the heir's own rows.
    const [assets, values] = await Promise.all([
      supabase.from("assets").select("id, name, dag_no").eq("case_id", family.id).order("position"),
      supabase.from("valuations").select("round_id, asset_id, amount")
        .in("round_id", rounds.data.map((r) => r.id)).eq("heir_id", ownHeirId),
    ]);
    if (assets.error) throw assets.error;
    if (values.error) throw values.error;
    const amountsOf = (roundId: string | undefined) => Object.fromEntries(
      values.data.filter((v) => v.round_id === roundId).map((v) => [v.asset_id, v.amount]));
    content = (
      <ValuesForm key={round.id} caseId={caseId} roundId={round.id} canChange={round.status === "open"}
        assets={assets.data.map((a) => ({ id: a.id, name: a.name, dagNo: a.dag_no }))}
        saved={amountsOf(round.id)} previous={amountsOf(previous?.id)} />
    );
  }

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <Link href={`/cases/${caseId}`} className="inline-flex min-h-11 items-center text-emerald-800 underline">
        কেসে ফিরে যান
      </Link>
      <h1 className="mt-2 text-2xl font-bold">আমার গোপন দাম</h1>
      <p className="mt-1 text-stone-600">
        {family.title}{round && `, রাউন্ড ${formatNumber(round.number)}`}
      </p>
      {content}
    </main>
  );
}
