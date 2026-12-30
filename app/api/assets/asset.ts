import { z } from "zod";
import { ASSET_TYPES } from "@/lib/contracts";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { ApiError } from "@/lib/supabase/api";

/** What a person types about one item. The limits match the `assets` table. */
export const AssetFields = z.object({
  type: z.enum(ASSET_TYPES),
  name: z.string().trim().min(1).max(120),
  dagNo: z.string().trim().max(60).nullable().transform((text) => text || null),
  /** In decimals (শতাংশ), with at most four digits after the point. */
  areaDecimal: z.number().positive().max(99_999_999)
    .refine((area) => Number(area.toFixed(4)) === area).nullable(),
});
export type AssetFields = z.infer<typeof AssetFields>;

/** A photo is always at `<case id>/<file name>`, so one case cannot use another's. */
export const isPhotoOfCase = (path: string, caseId: string) =>
  path.startsWith(`${caseId}/`) && /^[0-9a-f-]{36}\/[\w.-]+$/.test(path) && !path.includes("..");

export const ASSET_COLUMNS =
  "id, type, name, dag_no, area_decimal, photo_path, source, confirmed, position";
type AssetRow = Pick<
  Database["public"]["Tables"]["assets"]["Row"],
  "id" | "type" | "name" | "dag_no" | "area_decimal" | "photo_path" | "source" | "confirmed" | "position"
>;

export const toAsset = (row: AssetRow) => ({
  id: row.id,
  type: row.type,
  name: row.name,
  dagNo: row.dag_no,
  areaDecimal: row.area_decimal === null ? null : Number(row.area_decimal),
  photoPath: row.photo_path,
  source: row.source,
  confirmed: row.confirmed,
  position: row.position,
});
export type Asset = ReturnType<typeof toAsset>;

export const toRow = ({ type, name, dagNo, areaDecimal }: AssetFields) =>
  ({ type, name, dag_no: dagNo, area_decimal: areaDecimal });

export const sameFields = (a: AssetFields, b: AssetFields) =>
  a.type === b.type && a.name === b.name && a.dagNo === b.dagNo && a.areaDecimal === b.areaDecimal;

type Supabase = ReturnType<typeof createAdminClient>;

/** Property can change only before round one. A case leaves `draft` when that round starts. */
export async function requireDraftCase(supabase: Supabase, caseId: string) {
  const { data, error } = await supabase.from("cases").select("status").eq("id", caseId).single();
  if (error) throw error;
  if (data.status !== "draft") {
    throw new ApiError("conflict", "এই কেসে এখন আর সম্পত্তি বদলানো যাবে না।");
  }
}

/** Adds to the case history. Never put a price in `action`. */
export async function addEvent(
  supabase: Supabase, caseId: string, userId: string,
  action: "property_added" | "property_changed" | "property_confirmed",
) {
  const { error } = await supabase
    .from("events").insert({ case_id: caseId, actor_id: userId, action });
  if (error) throw error;
}
