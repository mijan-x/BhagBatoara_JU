import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, handleRoute } from "@/lib/supabase/api";
import { requireHeir, requireUser } from "@/lib/supabase/guards";

/** Optional: the share on the heir's screen, so nobody confirms one they have not seen. */
const Seen = z.object({ shareNum: z.int(), shareDen: z.int() });

export const POST = handleRoute(
  async (request: Request, { params }: RouteContext<"/api/heirs/[id]/confirm">) => {
    const { id } = await params;
    await requireUser();
    if (!z.uuid().safeParse(id).success) throw new ApiError("not_found");

    const supabase = createAdminClient();
    const { data: heir, error } = await supabase
      .from("heirs").select("id, case_id, share_num, share_den, share_confirmed_at")
      .eq("id", id).maybeSingle();
    if (error) throw error;
    if (!heir) throw new ApiError("not_found");
    const { userId, caseId, heirId } = await requireHeir(heir.case_id);
    if (heirId !== heir.id) throw new ApiError("forbidden");

    const found = await supabase
      .from("cases").select("status, precheck_passed_at").eq("id", caseId).single();
    if (found.error) throw found.error;
    if (!["draft", "active"].includes(found.data.status) || !found.data.precheck_passed_at ||
        heir.share_num === null || heir.share_den === null) {
      throw new ApiError("conflict", "এখনো অংশ ঠিক করা হয়নি।");
    }

    const seen = Seen.safeParse(await request.json().catch(() => null)).data ??
      { shareNum: heir.share_num, shareDen: heir.share_den };
    if (heir.share_confirmed_at && seen.shareNum === heir.share_num && seen.shareDen === heir.share_den) {
      return Response.json({ ok: true });
    }

    const saved = await supabase
      .from("heirs").update({ share_confirmed_at: new Date().toISOString() })
      .eq("id", heirId).eq("share_num", seen.shareNum).eq("share_den", seen.shareDen).select("id");
    if (saved.error) throw saved.error;
    if (saved.data.length === 0) {
      throw new ApiError("conflict", "আপনার অংশ বদলে গেছে। নতুন অংশটি দেখে নিশ্চিত করুন।");
    }
    const event = await supabase
      .from("events").insert({ case_id: caseId, actor_id: userId, action: "share_confirmed" });
    if (event.error) throw event.error;
    return Response.json({ ok: true });
  },
);
