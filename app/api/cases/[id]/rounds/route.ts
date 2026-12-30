import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleRoute } from "@/lib/supabase/api";
import { requireMediator } from "@/lib/supabase/guards";

const Started = z.object({ round_id: z.string(), number: z.number() });

export const POST = handleRoute(
  async (_request: Request, { params }: RouteContext<"/api/cases/[id]/rounds">) => {
    const { caseId, userId } = await requireMediator((await params).id);
    const { data, error } = await createAdminClient().rpc("start_first_round", {
      p_case_id: caseId,
      p_user_id: userId,
    });
    if (error) throw error;
    const round = Started.parse(data);
    return Response.json({ roundId: round.round_id, number: round.number });
  },
);
