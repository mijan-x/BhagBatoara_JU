import { z } from "zod";
import { ASSET_SOURCES, MAX_ASSETS } from "@/lib/contracts";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, handleRoute, readBody } from "@/lib/supabase/api";
import { requireMember, requireUser } from "@/lib/supabase/guards";
import { addEvent, ASSET_COLUMNS, AssetFields, isPhotoOfCase, requireDraftCase, toAsset, toRow } from "./asset";

const Body = AssetFields.partial({ dagNo: true, areaDecimal: true })
  .extend({ caseId: z.uuid(), confirmed: z.boolean().default(false),
    source: z.enum(ASSET_SOURCES).default("typed"), photoPath: z.string().max(200).nullable().default(null),
  })
  // A draft from Gemini is never confirmed on the way in. A person must look at it first.
  .refine((body) => !(body.source === "ai_draft" && body.confirmed));

const POSITIONS = Array.from({ length: MAX_ASSETS }, (_, i) => i + 1);

export const POST = handleRoute(async (request: Request) => {
  await requireUser();
  const { caseId: wantedCase, confirmed, type, name, dagNo = null, areaDecimal = null, source, photoPath } =
    await readBody(request, Body);
  const { caseId, userId } = await requireMember(wantedCase);
  if (photoPath && !isPhotoOfCase(photoPath, caseId)) throw new ApiError("bad_request");
  const supabase = createAdminClient();
  await requireDraftCase(supabase, caseId);

  // Two people can take the same free number at the same moment. The database
  // refuses the second one, which then tries the next free number.
  for (let attempt = 0; attempt < MAX_ASSETS; attempt++) {
    const taken = await supabase.from("assets").select("position").eq("case_id", caseId);
    if (taken.error) throw taken.error;
    const position = POSITIONS.find((p) => !taken.data.some((a) => a.position === p));
    if (!position) throw new ApiError("conflict", "একটি কেসে সর্বোচ্চ ৮টি সম্পত্তি রাখা যায়।");

    const saved = await supabase
      .from("assets").insert({
        ...toRow({ type, name, dagNo, areaDecimal }), case_id: caseId, confirmed, position,
        source, photo_path: photoPath,
      })
      .select(ASSET_COLUMNS).single();
    if (saved.error?.code === "23505") continue;
    if (saved.error) throw saved.error;
    await addEvent(supabase, caseId, userId, "property_added");
    return Response.json({ asset: toAsset(saved.data) });
  }
  throw new ApiError("conflict");
});
