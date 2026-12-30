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

const assets = await import("@/app/api/assets/route");
const asset = await import("@/app/api/assets/[id]/route");

const SHOP = { type: "shop", name: "বাজারের দোকান", dagNo: "৯০০৬", areaDecimal: 1.25 };

let family: TestFamily; // a draft case with six confirmed items
beforeAll(startDatabase, 60_000);
beforeEach(async () => {
  family = await addDemoFamily();
  server.userId = family.mediator;
});

const add = (body: object = {}) => assets.POST(post({ caseId: family.caseId, ...SHOP, ...body }));
const change = (body: unknown, id = family.assets[0]) => asset.PATCH(post(body), withId(id));
const rows = () => sql<{ position: number; name: string; confirmed: boolean }>(
  "select position, name, confirmed from assets where case_id = $1 order by position", [family.caseId]);
const row = async (id = family.assets[0]) =>
  (await sql("select type, name, dag_no, area_decimal::float as area, confirmed from assets where id = $1", [id]))[0];
const events = async () =>
  (await sql<{ action: string }>("select action from events where case_id = $1 order by created_at, action", [family.caseId]))
    .map((e) => e.action);

describe("adding property", () => {
  it("saves the item, unconfirmed, in the next place", async () => {
    const response = await add();
    expect(response.status).toBe(200);
    expect((await response.json()).asset).toEqual({
      id: expect.any(String), ...SHOP, photoPath: null, source: "typed", confirmed: false, position: 7,
    });
    expect((await rows()).at(-1)).toEqual({ position: 7, name: SHOP.name, confirmed: false });
    expect(await events()).toEqual(["property_added"]);
  });

  it("lets an heir add one, with only a type and a name", async () => {
    server.userId = family.heirs[2].userId;
    const response = await add({ name: "  পুকুর  ", dagNo: undefined, areaDecimal: undefined });
    expect((await response.json()).asset).toMatchObject({ name: "পুকুর", dagNo: null, areaDecimal: null });
  });

  it("uses the first free place", async () => {
    await sql("delete from assets where id = $1", [family.assets[1]]);
    expect((await (await add()).json()).asset.position).toBe(2);
  });

  it("allows eight items and refuses a ninth", async () => {
    expect([(await add()).status, (await add()).status, (await add()).status]).toEqual([200, 200, 409]);
    expect(await rows()).toHaveLength(8);
  });

  it("gives people who add at the same moment different places", async () => {
    const statuses = (await Promise.all([add(), add(), add()])).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 200, 409]);
    expect((await rows()).map((a) => a.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it.each([
    ["an unknown type", { type: "car" }],
    ["an empty name", { name: "   " }],
    ["a long name", { name: "ক".repeat(121) }],
    ["a zero area", { areaDecimal: 0 }],
    ["an area with five digits after the point", { areaDecimal: 1.00001 }],
    ["an area sent as text", { areaDecimal: "12" }],
    ["a broken case id", { caseId: "x" }],
  ])("refuses %s", async (_name, body) => {
    expect((await add(body)).status).toBe(400);
    expect(await rows()).toHaveLength(6);
  });

  it("refuses visitors and people from outside the case", async () => {
    server.userId = null;
    expect((await add()).status).toBe(401);
    server.userId = family.stranger;
    expect((await add()).status).toBe(403);
    expect(await rows()).toHaveLength(6);
  });
});

describe("changing property", () => {
  it("removes the confirmation when a confirmed item is edited", async () => {
    const response = await change({ name: "নতুন নাম" });
    expect((await response.json()).asset).toMatchObject({ name: "নতুন নাম", type: "plot", confirmed: false });
    expect(await row()).toMatchObject({ name: "নতুন নাম", confirmed: false });
    expect(await events()).toEqual(["property_changed"]);
  });

  it("keeps the confirmation when nothing really changed", async () => {
    expect((await change({ name: "homestead", type: "plot" })).status).toBe(200);
    expect(await row()).toMatchObject({ confirmed: true });
    expect(await events()).toEqual([]);
  });

  it("can edit and confirm together", async () => {
    await change({ ...SHOP, confirmed: true });
    expect(await row()).toEqual({ type: "shop", name: SHOP.name, dag_no: "৯০০৬", area: 1.25, confirmed: true });
  });

  it("can empty the dag number and the area", async () => {
    await change(SHOP);
    await change({ dagNo: "", areaDecimal: null });
    expect(await row()).toMatchObject({ dag_no: null, area: null, name: SHOP.name });
  });

  it("confirms only what the person has seen", async () => {
    const { id } = (await (await add()).json()).asset;
    await change({ areaDecimal: 2 }, id);
    expect((await change({ confirmed: true, seen: SHOP }, id)).status).toBe(409);
    expect(await row(id)).toMatchObject({ confirmed: false });
    expect((await change({ confirmed: true, seen: { ...SHOP, areaDecimal: 2 } }, id)).status).toBe(200);
    expect(await row(id)).toMatchObject({ confirmed: true });
  });

  it("takes the case from the item, not from the browser", async () => {
    const other = await addDemoFamily();
    server.userId = other.mediator;
    expect((await change({ caseId: other.caseId, name: "চুরি" })).status).toBe(403);
    expect(await row()).toMatchObject({ name: "homestead" });
  });

  it("refuses visitors, strangers, broken ids and empty changes", async () => {
    expect((await change({})).status).toBe(400);
    expect((await change({ seen: SHOP })).status).toBe(400);
    expect((await change({ name: "x" }, "not-an-id")).status).toBe(404);
    expect((await change({ name: "x" }, family.caseId)).status).toBe(404);
    server.userId = family.stranger;
    expect((await change({ name: "x" })).status).toBe(403);
    server.userId = null;
    expect((await change({ name: "x" })).status).toBe(401);
  });
});

describe("after round one starts, or the case stops", () => {
  it.each(["round", "stopped"])("nothing can change (%s)", async (state) => {
    if (state === "round") family = await addDemoFamily({ shares: true, round: true });
    else await sql("update cases set status = 'stopped' where id = $1", [family.caseId]);
    server.userId = family.mediator;
    const before = await rows();
    expect((await add()).status).toBe(409);
    expect((await change({ name: "নতুন" })).status).toBe(409);
    expect((await change({ confirmed: false })).status).toBe(409);
    expect(await rows()).toEqual(before);
  });
});
