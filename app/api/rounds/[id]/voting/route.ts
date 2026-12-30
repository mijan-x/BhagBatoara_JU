import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleRoute, readBody } from "@/lib/supabase/api";
import { caseIdOfRound, requireMediator } from "@/lib/supabase/guards";

const Body = z.object({ proposalId: z.uuid() });

export const POST = handleRoute(
  async (request: Request, { params }: RouteContext<"/api/rounds/[id]/voting">) => {
    const { id: roundId } = await params;
    const { userId } = await requireMediator(await caseIdOfRound(roundId));
    const { proposalId } = await readBody(request, Body);
    const { error } = await createAdminClient().rpc("put_to_vote", {
      p_round_id: roundId,
      p_proposal_id: proposalId,
      p_user_id: userId,
    });
    if (error) throw error;
    return Response.json({ ok: true });
  },
);
