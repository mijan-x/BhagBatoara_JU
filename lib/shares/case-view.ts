import "server-only";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/**
 * The case, its heirs in saved order, and who is looking. It reads as the
 * signed-in user, so someone from outside the case gets "not found".
 */
export async function loadCaseView(caseId: string) {
  if (!z.uuid().safeParse(caseId).success) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) redirect("/login");

  const [found, heirs] = await Promise.all([
    supabase.from("cases").select("id, title, status, mediator_id").eq("id", caseId).maybeSingle(),
    supabase.from("heirs")
      .select("id, user_id, display_name, relation, share_num, share_den, share_confirmed_at")
      .eq("case_id", caseId).order("position"),
  ]);
  if (found.error) throw found.error;
  if (heirs.error) throw heirs.error;
  if (!found.data) notFound();

  return {
    supabase,
    case: found.data,
    isMediator: found.data.mediator_id === userId,
    ownHeirId: heirs.data.find((h) => h.user_id === userId)?.id ?? null,
    heirs: heirs.data.map((h) => ({
      id: h.id,
      name: h.display_name,
      relation: h.relation,
      share: h.share_num !== null && h.share_den !== null
        ? { num: h.share_num, den: h.share_den } : null,
      confirmed: h.share_confirmed_at !== null,
      joined: h.user_id !== null,
    })),
  };
}

export type HeirView = Awaited<ReturnType<typeof loadCaseView>>["heirs"][number];
