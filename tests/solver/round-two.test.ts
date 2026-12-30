import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Division, SolveInput } from "@/lib/contracts";
import { solve } from "@/lib/solver";
import { demoExpected, demoInput } from "../fixtures/demo-family";
import { roundTwoExpected, roundTwoInput } from "../fixtures/demo-round-two";
import {
  addDemoFamily, post, server, sql, startDatabase, withId, type TestFamily,
} from "../fixtures/route-test";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", async () => ({
  createAdminClient: (await import("../fixtures/route-test")).createTestAdminClient,
}));
vi.mock("@/lib/supabase/server", async () => ({
  createClient: (await import("../fixtures/route-test")).createTestUserClient,
}));

const solveRoute = await import("@/app/api/rounds/[id]/solve/route");
const valuesRoute = await import("@/app/api/rounds/[id]/valuations/route");
const votingRoute = await import("@/app/api/rounds/[id]/voting/route");
const voteRoute = await import("@/app/api/proposals/[id]/vote/route");
const sharesRoute = await import("@/app/api/cases/[id]/shares/route");

const DAUGHTER = 3;
let family: TestFamily;

beforeAll(startDatabase, 60_000);
beforeEach(async () => {
  vi.stubEnv("INPUT_HASH_SECRET", "test-secret");
  family = await addDemoFamily({ shares: true, round: true, values: true });
});

const asMediator = () => { server.userId = family.mediator; };
const asHeir = (heir: number) => { server.userId = family.heirs[heir].userId; };

async function solveRound(roundId: string): Promise<string[]> {
  asMediator();
  const response = await solveRoute.POST(post(), withId(roundId));
  expect(response.status).toBe(200);
  return (await response.json()).proposalIds;
}
async function putToVote(roundId: string, proposalId: string) {
  asMediator();
  return (await votingRoute.POST(post({ proposalId }), withId(roundId))).status;
}
async function vote(heir: number, proposalId: string, decision: "accept" | "object", reason?: string) {
  asHeir(heir);
  const response = await voteRoute.POST(post({ decision, reason }), withId(proposalId));
  return { status: response.status, body: await response.json() };
}
async function saveValues(roundId: string, heir: number, input: SolveInput) {
  asHeir(heir);
  const own = input.values[input.heirs[heir].id];
  const values = input.assets.map((a, i) => ({ assetId: family.assets[i], amount: own[a.id] }));
  const request = new Request("http://localhost/api", { method: "PUT", body: JSON.stringify({ values }) });
  return (await valuesRoute.PUT(request, withId(roundId))).status;
}
/** An option from the database, with the names used in the demo family. */
async function savedOption(proposalId: string): Promise<Division> {
  const heirName = (id: string) => demoInput.heirs[family.heirs.findIndex((h) => h.id === id)].id;
  const [proposal] = await sql<{ type: Division["type"]; total_cash: number }>(
    "select type, total_cash from proposals where id = $1", [proposalId]);
  const owners = await sql<{ asset_id: string; heir_id: string }>(
    "select asset_id, heir_id from allocations where proposal_id = $1", [proposalId]);
  const cash = await sql<{ heir_id: string; amount: number }>(
    "select heir_id, amount from transfers where proposal_id = $1", [proposalId]);
  return {
    type: proposal.type,
    allocation: Object.fromEntries(owners.map((o) =>
      [demoInput.assets[family.assets.indexOf(o.asset_id)].id, heirName(o.heir_id)])),
    cash: Object.fromEntries(cash.map((c) => [heirName(c.heir_id), c.amount])),
    totalCash: proposal.total_cash,
  };
}
/** Round one up to the daughter's objection to Option A. */
async function objectInRoundOne() {
  const options = await solveRound(family.roundId);
  await putToVote(family.roundId, options[0]);
  await vote(0, options[0], "accept");
  const { body } = await vote(DAUGHTER, options[0], "object", "এত নগদ টাকা দিতে পারব না।");
  expect(body.roundStatus).toBe("objected");
  return { options, nextRoundId: body.nextRoundId as string };
}

describe("round-two values for the demo", () => {
  it("give exactly the expected options", () => {
    expect(solve(roundTwoInput)).toEqual(roundTwoExpected);
  });

  it("change only two of the daughter's values", () => {
    const changed = demoInput.heirs.flatMap(({ id }) =>
      demoInput.assets.filter((a) => demoInput.values[id][a.id] !== roundTwoInput.values[id][a.id])
        .map((a) => `${id} ${a.id}`));
    expect(changed).toEqual(["daughter pond", "daughter shop"]);
  });

  it("give a clearly different result", () => {
    const moved = (key: "highestValue" | "leastCash") => demoInput.assets.filter((a) =>
      demoExpected[key].allocation[a.id] !== roundTwoExpected[key].allocation[a.id]).length;
    expect([moved("highestValue"), moved("leastCash")]).toEqual([1, 5]);
    expect(roundTwoExpected.highestValue.totalCash).toBeLessThan(demoExpected.highestValue.totalCash / 2);
  });
});

describe("from an objection to an agreement", () => {
  it("solves round two with the new values, and every heir can accept it", async () => {
    const { options: first, nextRoundId } = await objectInRoundOne();
    const everyone = [0, 1, 2, 3];
    for (const heir of everyone) expect(await saveValues(nextRoundId, heir, roundTwoInput)).toBe(200);
    const second = await solveRound(nextRoundId);

    expect(await savedOption(second[0])).toEqual(roundTwoExpected.highestValue);
    expect(await savedOption(second[1])).toEqual(roundTwoExpected.leastCash);
    // Round one is still there, unchanged.
    expect(await savedOption(first[0])).toEqual(demoExpected.highestValue);
    expect(await savedOption(first[1])).toEqual(demoExpected.leastCash);

    expect(await putToVote(nextRoundId, second[0])).toBe(200);
    const results = [];
    for (const heir of everyone) results.push((await vote(heir, second[0], "accept")).body.roundStatus);
    expect(results).toEqual(["voting", "voting", "voting", "accepted"]);
    expect(await sql("select status from cases where id = $1", [family.caseId])).toEqual([{ status: "agreed" }]);
    expect(await sql("select number, status from rounds where case_id = $1 order by number", [family.caseId]))
      .toEqual([{ number: 1, status: "objected" }, { number: 2, status: "accepted" }]);
  });

  it("does not carry old values or votes into round two", async () => {
    const { nextRoundId } = await objectInRoundOne();
    expect(await sql("select 1 from valuations where round_id = $1", [nextRoundId])).toEqual([]);
    asMediator();
    expect((await solveRoute.POST(post(), withId(nextRoundId))).status).toBe(409);

    // Only the daughter saves. The others must save again too.
    await saveValues(nextRoundId, DAUGHTER, roundTwoInput);
    asMediator();
    expect((await solveRoute.POST(post(), withId(nextRoundId))).status).toBe(409);
    for (const heir of [0, 1, 2]) await saveValues(nextRoundId, heir, roundTwoInput);
    const [option] = await solveRound(nextRoundId);
    expect(await sql("select 1 from votes where proposal_id = $1", [option])).toEqual([]);
  });

  it("closes round one for good", async () => {
    const { options, nextRoundId } = await objectInRoundOne();
    asMediator();
    expect((await solveRoute.POST(post(), withId(family.roundId))).status).toBe(409);
    expect(await saveValues(family.roundId, DAUGHTER, roundTwoInput)).toBe(409);
    expect((await vote(1, options[0], "accept")).status).toBe(409);
    expect(await putToVote(family.roundId, options[1])).toBe(409);
    for (const heir of [0, 1, 2, 3]) await saveValues(nextRoundId, heir, roundTwoInput);
    await solveRound(nextRoundId);
    expect(await putToVote(nextRoundId, options[1])).toBe(404); // an option from round one
  });

  it("keeps the confirmed shares, which can no longer change", async () => {
    await objectInRoundOne();
    asMediator();
    const response = await sharesRoute.POST(post({
      mode: "calculate",
      precheck: {
        debtsSettled: true, funeralCostsSettled: true, willSettled: true, minorHeir: false,
        ownershipDisputed: false, muslimFamily: true, livingParentOrGrandparent: false,
        childDiedLeavingChildren: false,
      },
    }), withId(family.caseId));
    expect(response.status).toBe(409);
    expect(await sql("select 1 from heirs where case_id = $1 and share_confirmed_at is null", [family.caseId]))
      .toEqual([]);
  });

  it("gives the same options but a new round when nobody changes a value", async () => {
    const { nextRoundId } = await objectInRoundOne();
    for (const heir of [0, 1, 2, 3]) await saveValues(nextRoundId, heir, demoInput);
    const [option] = await solveRound(nextRoundId);
    expect(await savedOption(option)).toEqual(demoExpected.highestValue);
  });

  it("allows a second objection, which opens round three", async () => {
    const { nextRoundId } = await objectInRoundOne();
    for (const heir of [0, 1, 2, 3]) await saveValues(nextRoundId, heir, roundTwoInput);
    const [option] = await solveRound(nextRoundId);
    await putToVote(nextRoundId, option);
    const { body } = await vote(0, option, "object");
    expect(await sql("select number, status from rounds where id = $1", [body.nextRoundId]))
      .toEqual([{ number: 3, status: "open" }]);
  });
});
