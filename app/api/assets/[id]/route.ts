import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, handleRoute, readBody } from "@/lib/supabase/api";
import { requireMember, requireUser } from "@/lib/supabase/guards";
import {
  addEvent, ASSET_COLUMNS, AssetFields, requireDraftCase, sameFields, toAsset, toRow,
} from "../asset";

const Body = AssetFields.partial().extend({
  confirmed: z.boolean().optional(),
  /** Optional: the item on the person's screen, so nobody confirms one they have not seen. */
  seen: AssetFields.optional(),
}).refine((body) => Object.entries(body).some(([key, value]) => key !== "seen" && value !== undefined));

export const PATCH = handleRoute(
  async (request: Request, { params }: RouteContext<"/api/assets/[id]">) => {
    const { id } = await params;
    await requireUser();
    if (!z.uuid().safeParse(id).success) throw new ApiError("not_found");

    const supabase = createAdminClient();
    const found = await supabase
      .from("assets").select(`case_id, ${ASSET_COLUMNS}`).eq("id", id).maybeSingle();
    if (found.error) throw found.error;
    if (!found.data) throw new ApiError("not_found");
    // The case comes from the database, never from the browser.
    const { caseId, userId } = await requireMember(found.data.case_id);
    const { confirmed, seen, ...change } = await readBody(request, Body);
    await requireDraftCase(supabase, caseId);

    const before = toAsset(found.data);
    if (seen && !sameFields(seen, before)) {
      throw new ApiError("conflict", "এই সম্পত্তির তথ্য বদলে গেছে। নতুন তথ্য দেখে নিশ্চিত করুন।");
    }
    const after: AssetFields = {
      type: change.type ?? before.type,
      name: change.name ?? before.name,
      dagNo: change.dagNo === undefined ? before.dagNo : change.dagNo,
      areaDecimal: change.areaDecimal === undefined ? before.areaDecimal : change.areaDecimal,
    };
    const edited = !sameFields(before, after);
    // An edited item must be confirmed again.
    const nowConfirmed = confirmed ?? (before.confirmed && !edited);

    // Writes every field, so a confirmed row is exactly what this person confirmed.
    const saved = await supabase
      .from("assets").update({ ...toRow(after), confirmed: nowConfirmed })
      .eq("id", id).select(ASSET_COLUMNS).single();
    if (saved.error) throw saved.error;
    if (edited) await addEvent(supabase, caseId, userId, "property_changed");
    if (nowConfirmed && (edited || !before.confirmed)) {
      await addEvent(supabase, caseId, userId, "property_confirmed");
    }
    return Response.json({ asset: toAsset(saved.data) });
  },
);
