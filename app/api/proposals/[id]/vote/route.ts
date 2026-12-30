import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleRoute, readBody } from "@/lib/supabase/api";
import { caseIdOfProposal, requireHeir } from "@/lib/supabase/guards";

const Body = z.object({
  decision: z.enum(["accept", "object"]),
  reason: z.string().trim().max(500).optional(),
});

const Voted = z.object({
  round_status: z.enum(["voting", "accepted", "objected"]),
  next_round_id: z.string().nullable(),
});

export const POST = handleRoute(
  async (request: Request, { params }: RouteContext<"/api/proposals/[id]/vote">) => {
    const { id: proposalId } = await params;
    const { heirId } = await requireHeir(await caseIdOfProposal(proposalId));
    const { decision, reason } = await readBody(request, Body);

    const { data, error } = await createAdminClient().rpc("cast_vote", {
      p_proposal_id: proposalId,
      p_heir_id: heirId,
      p_decision: decision,
      p_reason: reason ?? "",
    });
    if (error) throw error;
    const vote = Voted.parse(data);
    return Response.json({
      roundStatus: vote.round_status,
      ...(vote.next_round_id && { nextRoundId: vote.next_round_id }),
    });
  },
);
