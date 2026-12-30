import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

const shares = await import("@/app/api/cases/[id]/shares/route");
const confirm = await import("@/app/api/heirs/[id]/confirm/route");

const READY = {
  debtsSettled: true, funeralCostsSettled: true, willSettled: true,
  minorHeir: false, ownershipDisputed: false,
};
const COVERED = { muslimFamily: true, livingParentOrGrandparent: false, childDiedLeavingChildren: false };
const CALCULATE = { mode: "calculate", precheck: { ...READY, ...COVERED } };

let family: TestFamily;
beforeAll(startDatabase, 60_000);
beforeEach(async () => {
  family = await addDemoFamily();
  server.userId = family.mediator;
});

const setShares = (body: unknown) => shares.POST(post(body), withId(family.caseId));
const manual = (list: [number, number][], precheck = {}) => ({
  mode: "manual",
  precheck: { ...READY, expertConfirmed: true, ...precheck },
  shares: list.map(([shareNum, shareDen], i) => ({ heirId: family.heirs[i].id, shareNum, shareDen })),
});
async function confirmAs(heir: number, asHeir = heir, body?: unknown) {
  server.userId = family.heirs[asHeir].userId;
  const response = await confirm.POST(post(body), withId(family.heirs[heir].id));
  server.userId = family.mediator;
  return response;
}
const saved = () => sql(
  `select share_num, share_den, share_confirmed_at is not null as confirmed
   from heirs where case_id = $1 order by position`, [family.caseId]);
const caseRow = async () =>
  (await sql("select status, precheck_passed_at is not null as passed from cases where id = $1", [family.caseId]))[0];

const NOTHING = Array(4).fill({ share_num: null, share_den: null, confirmed: false });

describe("setting shares", () => {
  it("calculates and saves the demo family's shares", async () => {
    const response = await setShares(CALCULATE);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.shares).toEqual([[1, 8], [7, 20], [7, 20], [7, 40]].map(([shareNum, shareDen], i) =>
      ({ heirId: family.heirs[i].id, shareNum, shareDen })));
    expect(await saved()).toEqual([[1, 8], [7, 20], [7, 20], [7, 40]].map(([share_num, share_den]) =>
      ({ share_num, share_den, confirmed: false })));
    expect(await caseRow()).toEqual({ status: "draft", passed: true });
  });

  it("changes nothing else about an heir", async () => {
    const heirs = () => sql(
      "select id, user_id, display_name, relation, position from heirs where case_id = $1 order by position",
      [family.caseId]);
    const before = await heirs();
    await setShares(CALCULATE);
    expect(await heirs()).toEqual(before);
  });

  it("saves manual shares that an expert confirmed", async () => {
    expect((await setShares(manual([[2, 8], [1, 4], [1, 4], [1, 4]]))).status).toBe(200);
    expect(await saved()).toEqual(Array(4).fill({ share_num: 1, share_den: 4, confirmed: false }));
  });

  it.each([
    ["shares that do not make one whole", () => manual([[1, 2], [1, 4], [1, 4], [1, 4]])],
    ["a missing heir", () => manual([[1, 2], [1, 4], [1, 4]])],
    ["no expert", () => manual(Array(4).fill([1, 4]), { expertConfirmed: false })],
    ["an unanswered question", () => ({ mode: "calculate", precheck: { ...COVERED, debtsSettled: true } })],
    ["the same heir twice", () => {
      const body = manual(Array(4).fill([1, 4]));
      body.shares[3].heirId = body.shares[0].heirId;
      return body;
    }],
  ])("refuses %s", async (_name, body) => {
    expect((await setShares(body())).status).toBe(400);
    expect(await saved()).toEqual(NOTHING);
  });

  it("does not guess for a family the rule does not cover", async () => {
    const precheck = { ...READY, ...COVERED, livingParentOrGrandparent: true };
    expect((await setShares({ mode: "calculate", precheck })).status).toBe(409);
    expect(await saved()).toEqual(NOTHING);
  });

  it.each(["debtsSettled", "funeralCostsSettled", "willSettled"])("waits until %s", async (key) => {
    const response = await setShares({ ...CALCULATE, precheck: { ...CALCULATE.precheck, [key]: false } });
    expect(response.status).toBe(409);
    expect(await saved()).toEqual(NOTHING);
    expect(await caseRow()).toEqual({ status: "draft", passed: false });
  });

  it.each(["minorHeir", "ownershipDisputed"])("stops the case for %s", async (key) => {
    const response = await setShares({ ...CALCULATE, precheck: { ...CALCULATE.precheck, [key]: true } });
    expect(response.status).toBe(409);
    expect((await response.json()).error.message).toContain("আইনজীবী");
    expect(await caseRow()).toEqual({ status: "stopped", passed: false });
    expect((await setShares(CALCULATE)).status).toBe(409);
  });

  it("clears old confirmations when shares are set again", async () => {
    await setShares(CALCULATE);
    await confirmAs(0);
    expect((await saved())[0]).toMatchObject({ confirmed: true });
    await setShares(CALCULATE);
    expect((await saved()).some((h) => h.confirmed)).toBe(false);
  });

  it("cannot change shares after round one starts", async () => {
    family = await addDemoFamily({ shares: true, round: true });
    server.userId = family.mediator;
    expect((await setShares(manual(Array(4).fill([1, 4])))).status).toBe(409);
    expect((await saved())[0]).toEqual({ share_num: 1, share_den: 8, confirmed: true });
  });

  it("is only for the mediator", async () => {
    server.userId = null;
    expect((await setShares(CALCULATE)).status).toBe(401);
    for (const user of [family.heirs[0].userId, family.stranger]) {
      server.userId = user;
      expect((await setShares(CALCULATE)).status).toBe(403);
    }
    expect(await saved()).toEqual(NOTHING);
  });
});

describe("confirming a share", () => {
  it("lets each heir confirm only their own", async () => {
    await setShares(CALCULATE);
    expect((await confirmAs(1, 0)).status).toBe(403);
    const response = await confirmAs(1);
    expect(await response.json()).toEqual({ ok: true });
    expect((await saved()).map((h) => h.confirmed)).toEqual([false, true, false, false]);
    expect((await confirmAs(1)).status).toBe(200); // pressing twice is harmless
  });

  it("refuses when no share is set yet", async () => {
    expect((await confirmAs(0)).status).toBe(409);
  });

  it("refuses when the share changed after the heir saw it", async () => {
    await setShares(CALCULATE);
    expect((await confirmAs(0, 0, { shareNum: 1, shareDen: 4 })).status).toBe(409);
    expect((await confirmAs(0, 0, { shareNum: 1, shareDen: 8 })).status).toBe(200);
  });

  it("refuses the mediator, strangers and visitors", async () => {
    await setShares(CALCULATE);
    for (const [user, status] of [[family.mediator, 403], [family.stranger, 403], [null, 401]] as const) {
      server.userId = user;
      expect((await confirm.POST(post(), withId(family.heirs[0].id))).status).toBe(status);
    }
    server.userId = family.heirs[0].userId;
    expect((await confirm.POST(post(), withId("not-an-id"))).status).toBe(404);
    expect((await confirm.POST(post(), withId(family.caseId))).status).toBe(404);
  });
});
