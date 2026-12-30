import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, handleRoute } from "@/lib/supabase/api";
import { requireMediator, requireUser } from "@/lib/supabase/guards";
import { createInviteToken, hashInviteToken } from "@/lib/supabase/invite-token";

/** A new link for an heir who has not joined yet. The old link stops working. */
export const POST = handleRoute(
  async (request: Request, { params }: RouteContext<"/api/heirs/[id]/invite">) => {
    const { id } = await params;
    await requireUser();
    if (!z.uuid().safeParse(id).success) throw new ApiError("not_found");
    const supabase = createAdminClient();
    const heir = await supabase.from("heirs").select("case_id, user_id").eq("id", id).maybeSingle();
    if (heir.error) throw heir.error;
    if (!heir.data) throw new ApiError("not_found");
    await requireMediator(heir.data.case_id);
    if (heir.data.user_id) throw new ApiError("conflict", "তিনি আগেই যোগ দিয়েছেন।");

    const token = createInviteToken();
    // If the old link is used at this moment, `used_at` is set and nothing changes here.
    const saved = await supabase
      .from("invites").update({ token_hash: hashInviteToken(token) })
      .eq("heir_id", id).is("used_at", null).select("heir_id");
    if (saved.error) throw saved.error;
    if (saved.data.length === 0) throw new ApiError("conflict", "তিনি আগেই যোগ দিয়েছেন।");
    return Response.json({ url: new URL(`/login?invite=${token}`, request.url).href });
  },
);
