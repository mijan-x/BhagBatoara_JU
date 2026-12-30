import type { SolveInput } from "@/lib/contracts";
import { solve } from "@/lib/solver";
import { hashInput } from "@/lib/solver/input-hash";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, handleRoute } from "@/lib/supabase/api";
import { caseIdOfRound, requireMediator } from "@/lib/supabase/guards";

type Supabase = ReturnType<typeof createAdminClient>;

/** Everything the solver needs, or a 409 while something is missing. PRIVATE: never return or log it. */
async function loadInput(supabase: Supabase, caseId: string, roundId: string): Promise<SolveInput> {
  const [heirs, assets, values] = await Promise.all([
    supabase.from("heirs").select("id, share_num, share_den, share_confirmed_at")
      .eq("case_id", caseId).order("position"),
    supabase.from("assets").select("id").eq("case_id", caseId).order("position"),
    supabase.from("valuations").select("heir_id, asset_id, amount").eq("round_id", roundId),
  ]);
  const error = heirs.error ?? assets.error ?? values.error;
  if (error) throw error;

  const input: SolveInput = {
    heirs: heirs.data!.map((heir) => {
      if (!heir.share_confirmed_at || heir.share_num === null || heir.share_den === null) {
        throw new ApiError("conflict", "সবাই এখনো নিজের অংশ নিশ্চিত করেননি।");
      }
      return { id: heir.id, shareNum: heir.share_num, shareDen: heir.share_den };
    }),
    assets: assets.data!,
    values: Object.fromEntries(heirs.data!.map((heir) => [heir.id, {}])),
  };
  for (const { heir_id, asset_id, amount } of values.data!) input.values[heir_id][asset_id] = amount;
  if (values.data!.length !== input.heirs.length * input.assets.length) {
    throw new ApiError("conflict", "সবাই এখনো সব সম্পত্তির দাম দেননি।");
  }
  return input;
}

async function solveAndSave(supabase: Supabase, caseId: string, roundId: string, userId: string, secret: string) {
  const input = await loadInput(supabase, caseId, roundId);
  const { highestValue, leastCash } = solve(input);
  const input_hash = hashInput(input, secret);
  const options = [highestValue, leastCash].map((division) => ({ id: crypto.randomUUID(), division }));

  const proposals = await supabase.from("proposals").insert(options.map(({ id, division }) =>
    ({ id, round_id: roundId, type: division.type, total_cash: division.totalCash, input_hash })));
  if (proposals.error) throw proposals.error;
  const allocations = await supabase.from("allocations").insert(options.flatMap(({ id, division }) =>
    input.assets.map((a) => ({ proposal_id: id, asset_id: a.id, heir_id: division.allocation[a.id] }))));
  if (allocations.error) throw allocations.error;
  const transfers = await supabase.from("transfers").insert(options.flatMap(({ id, division }) =>
    input.heirs.map((h) => ({ proposal_id: id, heir_id: h.id, amount: division.cash[h.id] }))));
  if (transfers.error) throw transfers.error;
  const event = await supabase
    .from("events").insert({ case_id: caseId, actor_id: userId, action: "options_ready" });
  if (event.error) throw event.error;
  return options.map(({ id }) => id);
}

/** Removes anything half saved, then lets the heirs and the mediator try again. */
async function reopen(supabase: Supabase, roundId: string) {
  // Allocations and transfers are deleted together with their proposal.
  const removed = await supabase.from("proposals").delete().eq("round_id", roundId);
  if (removed.error) throw removed.error;
  const opened = await supabase
    .from("rounds").update({ status: "open" }).eq("id", roundId).eq("status", "locked");
  if (opened.error) throw opened.error;
}

export const POST = handleRoute(
  async (_request: Request, { params }: RouteContext<"/api/rounds/[id]/solve">) => {
    const { id: roundId } = await params;
    const { caseId, userId } = await requireMediator(await caseIdOfRound(roundId));
    const secret = process.env.INPUT_HASH_SECRET;
    if (!secret) throw new Error("INPUT_HASH_SECRET is not set.");

    const supabase = createAdminClient();
    // Check first, so that pressing too early does not lock heirs out for a moment.
    await loadInput(supabase, caseId, roundId);

    // Only one request can move the round from open to locked. Values cannot
    // change after that, so they are read again inside solveAndSave.
    const locked = await supabase
      .from("rounds").update({ status: "locked" }).eq("id", roundId).eq("status", "open").select("id");
    if (locked.error) throw locked.error;
    if (locked.data.length === 0) throw new ApiError("conflict");

    try {
      return Response.json({ proposalIds: await solveAndSave(supabase, caseId, roundId, userId, secret) });
    } catch (error) {
      await reopen(supabase, roundId);
      throw error;
    }
  },
);
