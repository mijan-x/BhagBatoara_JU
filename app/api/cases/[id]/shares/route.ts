import { z } from "zod";
import { MAX_HEIRS } from "@/lib/contracts";
import { calculateShares, checkManualShares, checkPrecheck } from "@/lib/shares";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError, handleRoute, readBody } from "@/lib/supabase/api";
import { requireMediator } from "@/lib/supabase/guards";

const Precheck = z.object({
  debtsSettled: z.boolean(),
  funeralCostsSettled: z.boolean(),
  willSettled: z.boolean(),
  minorHeir: z.boolean(),
  ownershipDisputed: z.boolean(),
});

const Body = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("calculate"),
    precheck: Precheck.extend({
      muslimFamily: z.boolean(),
      livingParentOrGrandparent: z.boolean(),
      childDiedLeavingChildren: z.boolean(),
    }),
  }),
  z.object({
    mode: z.literal("manual"),
    precheck: Precheck.extend({ expertConfirmed: z.literal(true) }),
    shares: z
      .array(z.object({ heirId: z.uuid(), shareNum: z.int(), shareDen: z.int() }))
      .max(MAX_HEIRS),
  }),
]);

export const POST = handleRoute(
  async (request: Request, { params }: RouteContext<"/api/cases/[id]/shares">) => {
    const { caseId, userId } = await requireMediator((await params).id);
    const body = await readBody(request, Body);
    const supabase = createAdminClient();

    async function addEvent(action: string) {
      const { error } = await supabase
        .from("events").insert({ case_id: caseId, actor_id: userId, action });
      if (error) throw error;
    }
    /** Changes the case only while no round has started. */
    async function updateDraftCase(change: { status: "stopped" } | { precheck_passed_at: string }) {
      const { data, error } = await supabase
        .from("cases").update(change).eq("id", caseId).eq("status", "draft").select("id");
      if (error) throw error;
      if (data.length === 0) throw new ApiError("conflict", "এই কেসে এখন আর অংশ বদলানো যাবে না।");
    }

    const [found, heirs] = await Promise.all([
      supabase.from("cases").select("status").eq("id", caseId).single(),
      supabase.from("heirs").select("id, case_id, display_name, relation, position")
        .eq("case_id", caseId).order("position"),
    ]);
    if (found.error) throw found.error;
    if (heirs.error) throw heirs.error;
    if (found.data.status !== "draft") {
      throw new ApiError("conflict", "এই কেসে এখন আর অংশ বদলানো যাবে না।");
    }

    const { result } = checkPrecheck(body.precheck);
    if (result === "stop") {
      await updateDraftCase({ status: "stopped" });
      await addEvent("case_stopped");
      throw new ApiError("conflict", "কেসটি বন্ধ করা হয়েছে। একজন আইনজীবীর পরামর্শ নিন।");
    }
    if (result === "wait") {
      throw new ApiError("conflict", "আগে দেনা, শেষকৃত্যের খরচ ও উইল বা অসিয়ত মিটিয়ে নিন।");
    }

    let shares;
    if (body.mode === "calculate") {
      shares = calculateShares(heirs.data.map((h) => h.relation), body.precheck);
      if (!shares) {
        throw new ApiError("conflict", "এই পরিবারের অংশ অ্যাপ হিসাব করতে পারে না। বিশেষজ্ঞের দেওয়া অংশ লিখুন।");
      }
    } else {
      const byHeir = new Map(body.shares.map((s) => [s.heirId.toLowerCase(), s]));
      const inOrder = heirs.data.flatMap((h) => byHeir.get(h.id) ?? []);
      const complete =
        inOrder.length === heirs.data.length && body.shares.length === heirs.data.length;
      shares = complete
        ? checkManualShares(inOrder.map((s) => ({ num: s.shareNum, den: s.shareDen })))
        : null;
      if (!shares) throw new ApiError("bad_request", "সবার অংশ যোগ করলে ঠিক ১ হতে হবে।");
    }

    // One statement for the whole family, so nobody is left with an old share.
    // Rows that are sent without a confirmation lose the one they had.
    const saved = await supabase.from("heirs").upsert(
      heirs.data.map((heir, i) => ({
        ...heir,
        share_num: shares[i].num,
        share_den: shares[i].den,
        share_confirmed_at: null,
      })),
    );
    if (saved.error) throw saved.error;
    await updateDraftCase({ precheck_passed_at: new Date().toISOString() });
    await addEvent("shares_set");

    return Response.json({
      shares: heirs.data.map(({ id }, i) => ({
        heirId: id, shareNum: shares[i].num, shareDen: shares[i].den,
      })),
    });
  },
);
