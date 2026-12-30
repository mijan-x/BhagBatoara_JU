import type { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "./test-database";

let db: PGlite;

/** Runs one query as the server. */
async function server<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  await db.exec("set local role service_role");
  const { rows } = await db.query<T>(sql, params);
  await db.exec("reset role");
  return rows;
}

/** Runs one query as a signed-in browser. */
async function browser<T = Record<string, unknown>>(userId: string, sql: string) {
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
  await db.exec("set local role authenticated");
  const { rows } = await db.query<T>(sql);
  await db.exec("reset role");
  return rows;
}

/** Expects a refusal, then puts the database back as it was. */
async function refused(action: () => Promise<unknown>, code: string) {
  await db.exec("savepoint s");
  await expect(action()).rejects.toMatchObject({ code });
  await db.exec("rollback to s");
}

async function call<T>(fn: string, params: unknown[]) {
  const args = params.map((_, i) => `$${i + 1}`).join(", ");
  const [row] = await server<{ result: T }>(`select ${fn}(${args}) as result`, params);
  return row.result;
}

const newUser = async () =>
  (await db.query<{ id: string }>("insert into auth.users values (gen_random_uuid()) returning id"))
    .rows[0].id;

/** Two heirs with half each, and two confirmed items. */
async function createCase() {
  const [mediator, ...users] = [await newUser(), await newUser(), await newUser()];
  const hashes = users.map((id) => `hash-${id}`);
  const created = await call<{ case_id: string; heir_ids: string[] }>("create_case", [
    mediator, "Test family",
    JSON.stringify(hashes.map((token_hash) => ({ display_name: "Heir", relation: "son", token_hash }))),
  ]);
  for (const [i, user] of users.entries()) await call("accept_invite", [hashes[i], user]);
  await server("update heirs set share_num = 1, share_den = 2, share_confirmed_at = now() where case_id = $1",
    [created.case_id]);
  const assets = await server<{ id: string }>(
    `insert into assets (case_id, type, name, confirmed, position)
     values ($1, 'shop', 'Shop', true, 1), ($1, 'pond', 'Pond', true, 2) returning id`, [created.case_id]);
  return { mediator, users, hashes, caseId: created.case_id, heirs: created.heir_ids, assets: assets.map((a) => a.id) };
}

type Case = Awaited<ReturnType<typeof createCase>>;

const startRound = async (c: Case) =>
  (await call<{ round_id: string }>("start_first_round", [c.caseId, c.mediator])).round_id;

const save = (c: Case, roundId: string, heir: number, amounts: number[]) =>
  call<{ saved_count: number; total_count: number }>("save_valuations", [
    roundId, c.heirs[heir],
    JSON.stringify(amounts.map((amount, i) => ({ asset_id: c.assets[i], amount }))),
  ]);

/** What Member 3's solve route leaves behind: a locked round with one option. */
async function solve(roundId: string) {
  await server("update rounds set status = 'locked' where id = $1", [roundId]);
  const [row] = await server<{ id: string }>(
    `insert into proposals (round_id, type, total_cash, input_hash)
     values ($1, 'least_cash', 0, 'secret-hash') returning id`, [roundId]);
  return row.id;
}

async function openVote(c: Case) {
  const roundId = await startRound(c);
  await save(c, roundId, 0, [100, 200]);
  await save(c, roundId, 1, [300, 400]);
  const proposalId = await solve(roundId);
  await server("insert into transfers values ($1, $2, 5), ($1, $3, -5)", [proposalId, ...c.heirs]);
  await server("insert into allocations values ($1, $2, $3)", [proposalId, c.assets[0], c.heirs[0]]);
  await call("put_to_vote", [roundId, proposalId, c.mediator]);
  return { roundId, proposalId };
}

const vote = (proposalId: string, heirId: string, decision: string, reason = "") =>
  call<{ round_status: string; next_round_id: string | null }>(
    "cast_vote", [proposalId, heirId, decision, reason]);

beforeAll(async () => { db = await createTestDatabase(); }, 60_000);
afterAll(async () => { await db.close(); });
beforeEach(async () => { await db.exec("begin"); });
afterEach(async () => { await db.exec("rollback"); });

describe("who can read what", () => {
  const SHARED = ["cases", "heirs", "assets", "rounds", "events", "allocations", "transfers", "votes"];
  const count = async (user: string, table: string) =>
    (await browser(user, `select 1 from ${table}`)).length;

  it("shows an heir only their own values", async () => {
    const c = await createCase();
    await openVote(c);
    expect(await browser(c.users[0], "select heir_id, amount::int from valuations order by amount"))
      .toEqual([{ heir_id: c.heirs[0], amount: 100 }, { heir_id: c.heirs[0], amount: 200 }]);
    expect(await browser(c.users[0], `select * from valuations where heir_id = '${c.heirs[1]}'`))
      .toEqual([]);
  });

  it("shows the mediator no values at all", async () => {
    const c = await createCase();
    await openVote(c);
    expect(await count(c.mediator, "valuations")).toBe(0);
  });

  it("shows the case to its members and nothing to an outsider or another family", async () => {
    const c = await createCase();
    const { proposalId } = await openVote(c);
    await vote(proposalId, c.heirs[0], "accept");
    const other = await createCase();
    const outsider = await newUser();
    for (const table of SHARED) {
      for (const member of [c.mediator, ...c.users]) {
        expect(await count(member, table), table).toBeGreaterThan(0);
      }
      expect(await count(outsider, table), table).toBe(0);
    }
    expect(await browser(other.mediator, `select id from cases where id = '${c.caseId}'`)).toEqual([]);
    expect(await browser(outsider, "select id from proposals")).toEqual([]);
  });

  it("hides invites and the input hash", async () => {
    const c = await createCase();
    await openVote(c);
    expect(await browser(c.users[0], "select id, type, total_cash from proposals")).toHaveLength(1);
    for (const sql of ["select input_hash from proposals", "select * from proposals", "select * from invites"]) {
      await refused(() => browser(c.mediator, sql), "42501");
    }
  });

  it("stops a browser changing a value or a vote, or calling server functions", async () => {
    const c = await createCase();
    const { roundId, proposalId } = await openVote(c);
    for (const sql of [
      `insert into valuations values ('${roundId}', '${c.heirs[0]}', '${c.assets[0]}', 1)`,
      "update valuations set amount = 1", "delete from valuations",
      `insert into votes values ('${proposalId}', '${c.heirs[0]}', 'accept')`,
      "update votes set decision = 'accept'", "delete from votes",
      `select cast_vote('${proposalId}', '${c.heirs[1]}', 'accept', '')`,
      `select save_valuations('${roundId}', '${c.heirs[1]}', '[]')`,
      `select create_case('${c.users[0]}', 'x', '[]')`,
    ]) {
      await refused(() => browser(c.users[0], sql), "42501");
    }
  });

  it("sends live updates for rounds and votes only", async () => {
    const { rows } = await db.query(
      "select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1");
    expect(rows).toEqual([{ tablename: "rounds" }, { tablename: "votes" }]);
  });
});

describe("invites", () => {
  it("works once, but lets the same person open the link again", async () => {
    const c = await createCase();
    expect(await call("accept_invite", [c.hashes[0], c.users[0]])).toBe(c.caseId);
    const stranger = await newUser();
    await refused(() => call("accept_invite", [c.hashes[0], stranger]), "PT409");
    await refused(() => call("accept_invite", ["wrong", stranger]), "PT404");
  });

  it("does not let the mediator join as an heir, or one person as two heirs", async () => {
    const mediator = await newUser();
    const user = await newUser();
    await call("create_case", [mediator, "Family", JSON.stringify(
      ["a", "b"].map((token_hash) => ({ display_name: "Heir", relation: "son", token_hash })))]);
    await refused(() => call("accept_invite", ["a", mediator]), "PT403");
    await call("accept_invite", ["a", user]);
    await refused(() => call("accept_invite", ["b", user]), "PT409");
  });
});

describe("rounds and values", () => {
  it("starts only when shares and property are confirmed and shares make one whole", async () => {
    const c = await createCase();
    for (const change of [
      "update heirs set share_confirmed_at = null", "update heirs set share_den = 3",
      "update assets set confirmed = false", "delete from assets",
    ]) {
      await db.exec("savepoint change");
      await server(change);
      await refused(() => startRound(c), "PT409");
      await db.exec("rollback to change");
    }
    await startRound(c);
    expect(await server("select status from cases where id = $1", [c.caseId])).toEqual([{ status: "active" }]);
    await refused(() => startRound(c), "PT409");
  });

  it("adds thirds without a rounding error", async () => {
    const mediator = await newUser();
    const { case_id } = await call<{ case_id: string }>("create_case", [mediator, "Thirds", JSON.stringify(
      ["x", "y", "z"].map((token_hash) => ({ display_name: "Heir", relation: "son", token_hash })))]);
    await server("update heirs set share_num = 1, share_den = 3, share_confirmed_at = now() where case_id = $1", [case_id]);
    await server("insert into assets (case_id, type, name, confirmed, position) values ($1, 'shop', 'Shop', true, 1)", [case_id]);
    expect(await call("start_first_round", [case_id, mediator])).toMatchObject({ number: 1 });
  });

  it("saves zero, replaces old values and counts them", async () => {
    const c = await createCase();
    const roundId = await startRound(c);
    expect(await save(c, roundId, 0, [0])).toEqual({ saved_count: 1, total_count: 2 });
    expect(await save(c, roundId, 0, [7, 8])).toEqual({ saved_count: 2, total_count: 2 });
  });

  it("refuses values for a locked round, another case's item or another case's heir", async () => {
    const c = await createCase();
    const other = await createCase();
    const roundId = await startRound(c);
    await refused(() => save({ ...c, assets: other.assets }, roundId, 0, [1]), "PT400");
    await refused(() => save({ ...c, heirs: other.heirs }, roundId, 0, [1]), "PT403");
    await solve(roundId);
    await refused(() => save(c, roundId, 0, [1, 2]), "PT409");
  });
});

describe("voting", () => {
  it("cannot start before the round is solved, or with another round's option", async () => {
    const c = await createCase();
    const other = await createCase();
    const roundId = await startRound(c);
    const { proposalId } = await openVote(other);
    await refused(() => call("put_to_vote", [roundId, proposalId, c.mediator]), "PT404");
    const own = await solve(roundId);
    await server("update rounds set status = 'open' where id = $1", [roundId]);
    await refused(() => call("put_to_vote", [roundId, own, c.mediator]), "PT409");
  });

  it("agrees the case only when every heir accepts", async () => {
    const c = await createCase();
    const { proposalId } = await openVote(c);
    expect(await vote(proposalId, c.heirs[0], "accept")).toEqual({ round_status: "voting", next_round_id: null });
    await refused(() => vote(proposalId, c.heirs[0], "accept"), "PT409");
    expect(await vote(proposalId, c.heirs[1], "accept")).toEqual({ round_status: "accepted", next_round_id: null });
    expect(await server("select status from cases where id = $1", [c.caseId])).toEqual([{ status: "agreed" }]);
  });

  it("opens an empty new round after one objection and closes the old vote", async () => {
    const c = await createCase();
    const { proposalId } = await openVote(c);
    await vote(proposalId, c.heirs[0], "accept");
    const result = await vote(proposalId, c.heirs[1], "object", "  I need the shop  ");
    expect(result.round_status).toBe("objected");

    const next = result.next_round_id!;
    expect(await server("select number, status from rounds where id = $1", [next]))
      .toEqual([{ number: 2, status: "open" }]);
    expect(await server("select 1 from valuations where round_id = $1", [next])).toEqual([]);
    expect(await server(
      "select 1 from votes v join proposals p on p.id = v.proposal_id where p.round_id = $1", [next])).toEqual([]);
    expect(await server("select reason from votes where heir_id = $1", [c.heirs[1]]))
      .toEqual([{ reason: "I need the shop" }]);
    await refused(() => vote(proposalId, c.heirs[1], "accept"), "PT409");
    expect(await save(c, next, 0, [1, 2])).toEqual({ saved_count: 2, total_count: 2 });
  });
});

describe("photos", () => {
  const upload = (user: string, path: string, bucket = "documents") =>
    browser(user, `insert into storage.objects (bucket_id, name) values ('${bucket}', '${path}')`);

  it("lets members of the case add and view photos, and nobody else", async () => {
    const c = await createCase();
    const outsider = await newUser();
    await upload(c.users[0], `${c.caseId}/paper.jpg`);
    expect(await browser(c.mediator, "select name from storage.objects")).toHaveLength(1);
    expect(await browser(outsider, "select name from storage.objects")).toEqual([]);
    await refused(() => upload(outsider, `${c.caseId}/fake.jpg`), "42501");
  });

  it("refuses other paths and buckets, and never changes a photo", async () => {
    const c = await createCase();
    for (const path of ["paper.jpg", "x/paper.jpg", `${c.caseId}/a/b.jpg`, `${c.caseId}/`]) {
      await refused(() => upload(c.users[0], path), "42501");
    }
    await refused(() => upload(c.users[0], `${c.caseId}/paper.jpg`, "other"), "42501");
    await upload(c.users[0], `${c.caseId}/paper.jpg`);
    expect(await browser(c.users[0], "delete from storage.objects returning id")).toEqual([]);
    expect(await browser(c.users[0], "update storage.objects set name = 'x' returning id")).toEqual([]);
  });

  it("is a private bucket, and an item cannot use another case's photo", async () => {
    const c = await createCase();
    const other = await createCase();
    expect((await db.query("select public from storage.buckets")).rows).toEqual([{ public: false }]);
    await server("update assets set photo_path = $1 where id = $2", [`${c.caseId}/a.jpg`, c.assets[0]]);
    await refused(() => server("update assets set photo_path = $1 where id = $2",
      [`${other.caseId}/a.jpg`, c.assets[0]]), "23514");
  });
});

describe("after round one starts", () => {
  it("fixes shares and property, but still lets an heir join or confirm", async () => {
    const c = await createCase();
    await server("update assets set name = 'New name' where id = $1", [c.assets[0]]);
    await startRound(c);
    for (const sql of [
      "update assets set name = 'x'", "delete from assets",
      `insert into assets (case_id, type, name, position) values ('${c.caseId}', 'shop', 'x', 3)`,
      "update heirs set share_num = 1, share_den = 4", "delete from heirs",
      `insert into heirs (case_id, display_name, relation, position) values ('${c.caseId}', 'x', 'son', 3)`,
    ]) {
      await refused(() => server(sql), "PT409");
    }
    await server("update heirs set user_id = null, share_confirmed_at = now() where id = $1", [c.heirs[0]]);
  });

  it("still deletes a whole case", async () => {
    const c = await createCase();
    await openVote(c);
    await server("delete from cases where id = $1", [c.caseId]);
    expect(await server("select id from heirs")).toEqual([]);
    expect(await server("select id from assets")).toEqual([]);
  });
});

describe("saving both options", () => {
  async function ready() {
    const c = await createCase();
    const roundId = await startRound(c);
    await save(c, roundId, 0, [100, 200]);
    await save(c, roundId, 1, [300, 400]);
    const amounts = [[100, 200], [300, 400]];
    const values = c.heirs.flatMap((heir_id, i) =>
      c.assets.map((asset_id, j) => ({ heir_id, asset_id, amount: amounts[i][j] })));
    const option = (type: string, cash = 5) => ({
      type, total_cash: cash,
      allocation: { [c.assets[0]]: c.heirs[0], [c.assets[1]]: c.heirs[1] },
      cash: { [c.heirs[0]]: cash, [c.heirs[1]]: -cash },
    });
    const saveOptions = (used: unknown, options: unknown) => call<string[]>("save_options",
      [roundId, c.mediator, "hash", JSON.stringify(used), JSON.stringify(options)]);
    return { c, roundId, values, option, saveOptions, both: [option("highest_value"), option("least_cash")] };
  }
  const statusOf = async (roundId: string) =>
    (await server<{ status: string }>("select status from rounds where id = $1", [roundId]))[0].status;

  it("locks the round and saves everything, only once", async () => {
    const r = await ready();
    expect(await r.saveOptions(r.values, r.both)).toHaveLength(2);
    expect(await statusOf(r.roundId)).toBe("locked");
    expect(await server("select 1 from allocations")).toHaveLength(4);
    expect(await server("select 1 from transfers")).toHaveLength(4);
    await refused(() => r.saveOptions(r.values, r.both), "PT409");
  });

  it("saves nothing if a value changed after the solver read it", async () => {
    const r = await ready();
    await save(r.c, r.roundId, 0, [101, 200]);
    await refused(() => r.saveOptions(r.values, r.both), "PT409");
    expect(await statusOf(r.roundId)).toBe("open");
  });

  it("refuses options that do not fit the case", async () => {
    const r = await ready();
    const other = await createCase();
    const good = r.option("highest_value");
    for (const bad of [
      [good], [good, good],
      [good, { ...r.option("least_cash"), cash: { [r.c.heirs[0]]: 5, [r.c.heirs[1]]: -4 } }],
      [good, { ...r.option("least_cash"), allocation: { [r.c.assets[0]]: r.c.heirs[0] } }],
      [good, { ...r.option("least_cash"), allocation: { [r.c.assets[0]]: other.heirs[0], [r.c.assets[1]]: r.c.heirs[1] } }],
    ]) {
      await db.exec("savepoint bad");
      await expect(r.saveOptions(r.values, bad)).rejects.toThrow();
      await db.exec("rollback to bad");
      expect(await statusOf(r.roundId)).toBe("open");
    }
    expect(await server("select id from proposals")).toEqual([]);
  });
});

describe("request limits", () => {
  it("counts each person and each action separately, and forgets after an hour", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const take = (user: string, action = "extract") => call<boolean>("take_request", [user, action, 2]);
    expect([await take(a), await take(a), await take(a)]).toEqual([true, true, false]);
    expect([await take(b), await take(a, "explain")]).toEqual([true, true]);
    await db.exec("update private.request_log set created_at = now() - interval '61 minutes'");
    expect(await take(a)).toBe(true);
    await refused(() => browser(a, `select take_request('${b}', 'extract', 2)`), "42501");
    await refused(() => browser(a, "select * from private.request_log"), "42501");
  });
});
