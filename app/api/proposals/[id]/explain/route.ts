import { explainWithGemini, type ExplainRow } from "@/lib/ai/explain";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { explainDivision } from "@/lib/ai/template";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleRoute } from "@/lib/supabase/api";
import { caseIdOfProposal, requireMember } from "@/lib/supabase/guards";
import { limitGeminiRequests } from "@/lib/supabase/request-limit";

export const maxDuration = 30;

/** Always answers: Gemini's text if it matches the saved division, else the fixed one. */
export const POST = handleRoute(
  async (_request: Request, { params }: RouteContext<"/api/proposals/[id]/explain">) => {
    const { id } = await params;
    const { caseId, userId } = await requireMember(await caseIdOfProposal(id));
    const supabase = createAdminClient();
    const [proposal, heirs, assets, allocations, transfers] = await Promise.all([
      supabase.from("proposals").select("explanation_bn").eq("id", id).single(),
      supabase.from("heirs").select("id, display_name, relation").eq("case_id", caseId).order("position"),
      supabase.from("assets").select("id, name").eq("case_id", caseId).order("position"),
      supabase.from("allocations").select("asset_id, heir_id").eq("proposal_id", id),
      supabase.from("transfers").select("heir_id, amount").eq("proposal_id", id),
    ]);
    const error = proposal.error ?? heirs.error ?? assets.error ?? allocations.error ?? transfers.error;
    if (error) throw error;
    // Only Gemini's checked text is saved. The fixed text is quick to make again.
    if (proposal.data!.explanation_bn) {
      return Response.json({ explanationBn: proposal.data!.explanation_bn, source: "ai" });
    }

    const rows: ExplainRow[] = heirs.data!.map((heir) => ({
      name: heir.display_name,
      relation: heir.relation,
      items: assets.data!
        .filter((a) => allocations.data!.some((x) => x.asset_id === a.id && x.heir_id === heir.id))
        .map((a) => a.name),
      cash: transfers.data!.find((t) => t.heir_id === heir.id)?.amount ?? 0,
    }));
    if (isGeminiConfigured()) {
      try {
        await limitGeminiRequests(userId, "explain");
        const explanationBn = await explainWithGemini(rows);
        const saved = await supabase
          .from("proposals").update({ explanation_bn: explanationBn }).eq("id", id).select("id");
        if (saved.error) throw saved.error;
        return Response.json({ explanationBn, source: "ai" });
      } catch {
        // Too many requests, no answer or a wrong one. The fixed text below always works.
      }
    }
    return Response.json({ explanationBn: explainDivision(rows), source: "template" });
  },
);
