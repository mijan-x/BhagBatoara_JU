import { createAdminClient } from "@/lib/supabase/admin";
import { handleRoute } from "@/lib/supabase/api";
import { caseIdOfRound, requireMember } from "@/lib/supabase/guards";

export const GET = handleRoute(
  async (_request: Request, { params }: RouteContext<"/api/rounds/[id]/progress">) => {
    const { id: roundId } = await params;
    const { caseId } = await requireMember(await caseIdOfRound(roundId));
    const supabase = createAdminClient();

    // Never select `amount` here. Everyone in the case can call this route.
    const [heirs, assets, values] = await Promise.all([
      supabase.from("heirs").select("id").eq("case_id", caseId).order("position"),
      supabase.from("assets").select("id").eq("case_id", caseId),
      supabase.from("valuations").select("heir_id").eq("round_id", roundId),
    ]);
    const error = heirs.error ?? assets.error ?? values.error;
    if (error) throw error;

    const total = assets.data!.length;
    return Response.json({
      heirs: heirs.data!.map(({ id }) => ({
        heirId: id,
        finished: total > 0 && values.data!.filter((v) => v.heir_id === id).length === total,
      })),
    });
  },
);
