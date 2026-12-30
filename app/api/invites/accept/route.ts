import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleRoute, readBody } from "@/lib/supabase/api";
import { requireUser } from "@/lib/supabase/guards";
import { hashInviteToken } from "@/lib/supabase/invite-token";

const Body = z.object({ token: z.string().min(1).max(200) });

export const POST = handleRoute(async (request: Request) => {
  const { userId } = await requireUser();
  const { token } = await readBody(request, Body);
  const { data, error } = await createAdminClient().rpc("accept_invite", {
    p_token_hash: hashInviteToken(token),
    p_user_id: userId,
  });
  if (error) throw error;
  return Response.json({ caseId: data });
});
