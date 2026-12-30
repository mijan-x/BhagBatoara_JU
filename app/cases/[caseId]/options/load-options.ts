import "server-only";
import { ownResult } from "@/lib/shares/own-result";
import type { loadCaseView } from "@/lib/shares/case-view";

type CaseView = Awaited<ReturnType<typeof loadCaseView>>;

/** The newest round and its options. `own` is filled only for the signed-in heir. */
export async function loadOptions({ supabase, case: family, heirs, ownHeirId }: CaseView) {
  const latest = await supabase
    .from("rounds").select("id, number, status, voting_proposal_id")
    .eq("case_id", family.id).order("number", { ascending: false }).limit(1).maybeSingle();
  if (latest.error) throw latest.error;
  const round = latest.data;
  if (!round) return { round: null, options: [], same: false };

  const [proposals, assets] = await Promise.all([
    supabase.from("proposals").select("id, type, total_cash").eq("round_id", round.id),
    supabase.from("assets").select("id, name").eq("case_id", family.id).order("position"),
  ]);
  if (proposals.error) throw proposals.error;
  if (assets.error) throw assets.error;
  if (proposals.data.length === 0) return { round, options: [], same: false };

  const ids = proposals.data.map((p) => p.id);
  const [allocations, transfers, values] = await Promise.all([
    supabase.from("allocations").select("proposal_id, asset_id, heir_id").in("proposal_id", ids),
    supabase.from("transfers").select("proposal_id, heir_id, amount").in("proposal_id", ids),
    // PRIVATE. The access rules also limit this to the heir's own rows.
    ownHeirId
      ? supabase.from("valuations").select("asset_id, amount").eq("round_id", round.id).eq("heir_id", ownHeirId)
      : null,
  ]);
  if (allocations.error) throw allocations.error;
  if (transfers.error) throw transfers.error;
  if (values?.error) throw values.error;

  // The page can load while the options are still being saved.
  const complete =
    proposals.data.length === 2 &&
    allocations.data.length === 2 * assets.data.length &&
    transfers.data.length === 2 * heirs.length;
  if (!complete) return { round, options: [], same: false };

  const ownShare = heirs.find((h) => h.id === ownHeirId)?.share;
  const ownValues = Object.fromEntries((values?.data ?? []).map((v) => [v.asset_id, v.amount]));

  const options = (["highest_value", "least_cash"] as const).map((type) => {
    const proposal = proposals.data.find((p) => p.type === type)!;
    const ownerOf = new Map(allocations.data
      .filter((a) => a.proposal_id === proposal.id).map((a) => [a.asset_id, a.heir_id]));
    const cashOf = new Map(transfers.data
      .filter((t) => t.proposal_id === proposal.id).map((t) => [t.heir_id, t.amount]));
    const itemsOf = (heirId: string) => assets.data.filter((a) => ownerOf.get(a.id) === heirId);
    return {
      id: proposal.id,
      type,
      totalCash: proposal.total_cash,
      owners: assets.data.map((a) => ownerOf.get(a.id)),
      rows: heirs.map((heir) => ({
        heirId: heir.id,
        name: heir.name,
        items: itemsOf(heir.id).map((a) => a.name),
        cash: cashOf.get(heir.id)!,
      })),
      own: ownHeirId && ownShare
        ? {
            share: ownShare,
            ...ownResult({
              share: ownShare,
              values: ownValues,
              received: itemsOf(ownHeirId).map((a) => a.id),
              cash: cashOf.get(ownHeirId)!,
            }),
          }
        : null,
    };
  });
  // The same items always mean the same cash, so only the items are compared.
  const same = options[0].owners.every((owner, i) => owner === options[1].owners[i]);
  return { round, options, same };
}

export type Option = Awaited<ReturnType<typeof loadOptions>>["options"][number];
