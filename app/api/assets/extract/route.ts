import { z } from "zod";
import { requireDraftCase, isPhotoOfCase } from "@/app/api/assets/asset";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { readPaper } from "@/lib/ai/read-paper";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, handleRoute, readBody } from "@/lib/supabase/api";
import { requireMember, requireUser } from "@/lib/supabase/guards";
import { limitGeminiRequests } from "@/lib/supabase/request-limit";

const Body = z.object({ caseId: z.uuid(), photoPath: z.string().max(200) });
const FAILED = "ছবি থেকে তথ্য পড়া গেল না। ছবি দেখে নিজে লিখুন।";

export const maxDuration = 30;

/** Gives a draft of the items on a photo. Nothing is saved here. */
export const POST = handleRoute(async (request: Request) => {
  await requireUser();
  const { caseId: wantedCase, photoPath } = await readBody(request, Body);
  const { caseId, userId } = await requireMember(wantedCase);
  // The server client below can read every photo, so check the case first.
  if (!isPhotoOfCase(photoPath, caseId)) throw new ApiError("bad_request");
  const supabase = createAdminClient();
  await requireDraftCase(supabase, caseId);
  if (!isGeminiConfigured()) throw new ApiError("conflict", FAILED);

  const photo = await supabase.storage.from("documents").download(photoPath);
  if (photo.error) throw new ApiError("not_found", "ছবিটি পাওয়া যায়নি।");
  await limitGeminiRequests(userId, "extract");
  try {
    return Response.json({ draft: await readPaper(photo.data) });
  } catch {
    throw new ApiError("conflict", FAILED);
  }
});
