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

export const POST = handleRoute(
  async (_request: Request, { params }: RouteContext<"/api/rounds/[id]/solve">) => {
    const { id: roundId } = await params;
    const { caseId, userId } = await requireMediator(await caseIdOfRound(roundId));
    const secret = process.env.INPUT_HASH_SECRET;
    if (!secret) throw new Error("INPUT_HASH_SECRET is not set.");

    const supabase = createAdminClient();
    const input = await loadInput(supabase, caseId, roundId);
    const { highestValue, leastCash } = solve(input);

    // Locks the round and saves everything in one step, or changes nothing. It
    // answers 409 if a value changed meanwhile or another request came first.
    const { data, error } = await supabase.rpc("save_options", {
      p_round_id: roundId,
      p_user_id: userId,
      p_input_hash: hashInput(input, secret),
      p_values: input.heirs.flatMap((heir) => input.assets.map((asset) =>
        ({ heir_id: heir.id, asset_id: asset.id, amount: input.values[heir.id][asset.id] }))),
      p_options: [highestValue, leastCash].map(({ type, totalCash, allocation, cash }) =>
        ({ type, total_cash: totalCash, allocation, cash })),
    });
    if (error) throw error;
    return Response.json({ proposalIds: data });
  },
);
