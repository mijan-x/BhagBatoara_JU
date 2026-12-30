import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleRoute, readBody } from "@/lib/supabase/api";
import { requireUser } from "@/lib/supabase/guards";
import { createInviteToken, hashInviteToken } from "@/lib/supabase/invite-token";

const Body = z.object({
  title: z.string().trim().min(1).max(120),
  heirs: z
    .array(
      z.object({
        displayName: z.string().trim().min(1).max(80),
        relation: z.enum(["wife", "husband", "son", "daughter", "other"]),
      }),
    )
    .min(1)
    .max(5),
});

const Created = z.object({ case_id: z.string(), heir_ids: z.array(z.string()) });

export const POST = handleRoute(async (request: Request) => {
  const { userId } = await requireUser();
  const { title, heirs } = await readBody(request, Body);
  const tokens = heirs.map(createInviteToken);

  const { data, error } = await createAdminClient().rpc("create_case", {
    p_mediator_id: userId,
    p_title: title,
    p_heirs: heirs.map((heir, i) => ({
      display_name: heir.displayName,
      relation: heir.relation,
      token_hash: hashInviteToken(tokens[i]),
    })),
  });
  if (error) throw error;
  const created = Created.parse(data);

  return Response.json({
    caseId: created.case_id,
    invites: created.heir_ids.map((heirId, i) => ({
      heirId,
      url: new URL(`/login?invite=${tokens[i]}`, request.url).href,
    })),
  });
});
