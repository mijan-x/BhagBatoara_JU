import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleRoute, readBody } from "@/lib/supabase/api";
import { caseIdOfRound, requireHeir } from "@/lib/supabase/guards";

const Body = z.object({
  values: z
    .array(z.object({ assetId: z.uuid(), amount: z.int().min(0).max(1_000_000_000_000) }))
    .min(1)
    .max(8)
    .refine((values) => new Set(values.map((v) => v.assetId.toLowerCase())).size === values.length),
});

const Saved = z.object({ saved_count: z.number(), total_count: z.number() });

export const PUT = handleRoute(
  async (request: Request, { params }: RouteContext<"/api/rounds/[id]/valuations">) => {
    const { id: roundId } = await params;
    const { heirId } = await requireHeir(await caseIdOfRound(roundId));
    const { values } = await readBody(request, Body);

    const { data, error } = await createAdminClient().rpc("save_valuations", {
      p_round_id: roundId,
      p_heir_id: heirId,
      p_values: values.map((v) => ({ asset_id: v.assetId, amount: v.amount })),
    });
    if (error) throw error;
    const saved = Saved.parse(data);
    return Response.json({ savedCount: saved.saved_count, totalCount: saved.total_count });
  },
);
