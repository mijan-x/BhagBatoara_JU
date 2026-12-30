import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { demoExpected, demoInput } from "../fixtures/demo-family";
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

const { POST } = await import("@/app/api/rounds/[id]/solve/route");

let family: TestFamily;
const solveRound = () => POST(post(), withId(family.roundId));

const roundStatus = async () =>
  (await sql<{ status: string }>("select status from rounds where id = $1", [family.roundId]))[0].status;
const options = () => sql<{ id: string; type: string; total_cash: number; input_hash: string }>(
  "select id, type, total_cash, input_hash from proposals where round_id = $1 order by type", [family.roundId]);

beforeAll(startDatabase, 60_000);
beforeEach(async () => {
  vi.stubEnv("INPUT_HASH_SECRET", "test-secret");
  server.breakIf = () => false;
  family = await addDemoFamily({ shares: true, round: true, values: true });
  server.userId = family.mediator;
});

describe("solving a round", () => {
  it("saves the demo family's Options A and B and locks the round", async () => {
    const response = await solveRound();
    expect(response.status).toBe(200);
    const body = await response.json();
    const rows = await options();
    expect(Object.keys(body)).toEqual(["proposalIds"]);
    expect(body.proposalIds).toEqual(rows.map((r) => r.id));
    expect(await roundStatus()).toBe("locked");

    for (const [i, expected] of [demoExpected.highestValue, demoExpected.leastCash].entries()) {
      expect(rows[i]).toMatchObject({ type: expected.type, total_cash: expected.totalCash });
      const cash = await sql<{ heir_id: string; amount: number }>(
        "select heir_id, amount from transfers where proposal_id = $1", [rows[i].id]);
      const owners = await sql<{ asset_id: string; heir_id: string }>(
        "select asset_id, heir_id from allocations where proposal_id = $1", [rows[i].id]);
      const heirName = (id: string) => demoInput.heirs[family.heirs.findIndex((h) => h.id === id)].id;
      const assetName = (id: string) => demoInput.assets[family.assets.indexOf(id)].id;
      expect(Object.fromEntries(cash.map((c) => [heirName(c.heir_id), c.amount]))).toEqual(expected.cash);
      expect(Object.fromEntries(owners.map((o) => [assetName(o.asset_id), heirName(o.heir_id)])))
        .toEqual(expected.allocation);
    }
  });

  it("saves a keyed hash that depends on the secret", async () => {
    await solveRound();
    const [first] = await options();
    expect(first.input_hash).toMatch(/^[0-9a-f]{64}$/);

    await sql("delete from proposals where round_id = $1", [family.roundId]);
    await sql("update rounds set status = 'open' where id = $1", [family.roundId]);
    vi.stubEnv("INPUT_HASH_SECRET", "another-secret");
    await solveRound();
    expect((await options())[0].input_hash).not.toBe(first.input_hash);
  });

  it("solves only once when pressed twice together", async () => {
    const statuses = (await Promise.all([solveRound(), solveRound()])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(await options()).toHaveLength(2);
    expect((await solveRound()).status).toBe(409);
    expect(await roundStatus()).toBe("locked");
  });

  it("does not start while a value or a confirmation is missing", async () => {
    const [value] = await sql<{ amount: number }>(
      "delete from valuations where round_id = $1 and heir_id = $2 and asset_id = $3 returning amount",
      [family.roundId, family.heirs[2].id, family.assets[4]]);
    expect((await solveRound()).status).toBe(409);
    await sql("insert into valuations values ($1, $2, $3, $4)",
      [family.roundId, family.heirs[2].id, family.assets[4], value.amount]);
    await sql("update heirs set share_confirmed_at = null where id = $1", [family.heirs[3].id]);
    expect((await solveRound()).status).toBe(409);
    expect(await roundStatus()).toBe("open");
    expect(await options()).toEqual([]);
  });

  it.each(["proposals", "allocations", "transfers", "events"])(
    "saves nothing and leaves the round open when saving %s fails", async (table) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      // Break the last row of this table, after everything before it was written.
      await sql(`create function pg_temp.fail() returns trigger language plpgsql as
        $$ begin raise exception 'broken on purpose'; end $$`);
      await sql(`create trigger broken after insert on public.${table}
        for each statement execute function pg_temp.fail()`);
      try {
        expect((await solveRound()).status).toBe(500);
      } finally {
        await sql(`drop trigger broken on public.${table}`);
        await sql("drop function pg_temp.fail()");
      }
      expect(await roundStatus()).toBe("open");
      expect(await options()).toEqual([]);
      expect((await solveRound()).status).toBe(200); // and it can be tried again
    });

  it("refuses when a value changes while it is solving", async () => {
    server.breakIf = (_method, path) => {
      if (path.endsWith("/rpc/save_options")) changed = changeOneValue();
      return false;
    };
    let changed: Promise<unknown> | undefined;
    const changeOneValue = () => sql(
      "update valuations set amount = amount + 1 where round_id = $1 and heir_id = $2 and asset_id = $3",
      [family.roundId, family.heirs[0].id, family.assets[0]]);
    expect((await solveRound()).status).toBe(409);
    await changed;
    expect(await roundStatus()).toBe("open");
    expect(await options()).toEqual([]);
  });

  it("does not lock the round when the secret is not set", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("INPUT_HASH_SECRET", "");
    expect((await solveRound()).status).toBe(500);
    expect(await roundStatus()).toBe("open");
  });

  it("is only for the mediator", async () => {
    for (const [user, status] of [[family.heirs[0].userId, 403], [family.stranger, 403], [null, 401]] as const) {
      server.userId = user;
      expect((await solveRound()).status).toBe(status);
    }
    expect(await roundStatus()).toBe("open");
  });

  it("never returns or logs a value", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const texts: string[] = [];
    server.breakIf = (method, path) => method === "POST" && path.endsWith("/rpc/save_options");
    texts.push(await (await solveRound()).text());
    server.breakIf = () => false;
    texts.push(await (await solveRound()).text());
    texts.push(JSON.stringify(log.mock.calls));
    texts.push(JSON.stringify(await sql("select action from events where case_id = $1", [family.caseId])));
    expect(texts.join(" ")).not.toMatch(/\d00000/);
  });
});
