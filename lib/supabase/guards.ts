import "server-only";
import { z } from "zod";
import { createAdminClient } from "./admin";
import { ApiError } from "./api";
import { createClient } from "./server";

export type Member =
  | { userId: string; caseId: string; role: "mediator"; heirId: null }
  | { userId: string; caseId: string; role: "heir"; heirId: string };

/** The signed-in user, or a 401. */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) throw new ApiError("not_signed_in");
  return { userId };
}

/** The mediator or an heir of this case. Anyone else gets a 403. */
export async function requireMember(caseId: string): Promise<Member> {
  const { userId } = await requireUser();
  if (!z.uuid().safeParse(caseId).success) throw new ApiError("not_found");

  const { data, error } = await createAdminClient()
    .from("cases")
    .select("mediator_id, heirs(id, user_id)")
    .eq("id", caseId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError("not_found");

  if (data.mediator_id === userId) return { userId, caseId, role: "mediator", heirId: null };
  const heir = data.heirs.find((h) => h.user_id === userId);
  if (heir) return { userId, caseId, role: "heir", heirId: heir.id };
  throw new ApiError("forbidden");
}

/** The mediator of this case, or a 403. */
export async function requireMediator(caseId: string) {
  const member = await requireMember(caseId);
  if (member.role !== "mediator") throw new ApiError("forbidden");
  return member;
}

/** An heir of this case, or a 403. Use the returned `heirId`, never one sent by the browser. */
export async function requireHeir(caseId: string) {
  const member = await requireMember(caseId);
  if (member.role !== "heir") throw new ApiError("forbidden");
  return member;
}
