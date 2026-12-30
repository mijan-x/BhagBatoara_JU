import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "./test-database";

const TABLES = [
  "allocations", "assets", "cases", "events", "heirs", "invites",
  "proposals", "rounds", "transfers", "valuations", "votes",
];

let db: PGlite;

async function insertId(sql: string, params: unknown[] = []) {
  const { rows } = await db.query<{ id: string }>(`${sql} returning id`, params);
  return rows[0].id;
}

async function createFamily() {
  const mediator = await insertId("insert into auth.users values (gen_random_uuid())");
  const caseId = await insertId(
    "insert into cases (title, mediator_id) values ('Test family', $1)", [mediator]);
  const heir = (position: number) => insertId(
    `insert into heirs (case_id, display_name, relation, position)
     values ($1, 'Heir', 'son', $2)`, [caseId, position]);
  const heirId = await heir(1);
  const assetId = await insertId(
    "insert into assets (case_id, type, name, position) values ($1, 'shop', 'Shop', 1)", [caseId]);
  const roundId = await insertId(
    "insert into rounds (case_id, number) values ($1, 1)", [caseId]);
  const proposal = (round: string, type = "least_cash") => insertId(
    `insert into proposals (round_id, type, total_cash, input_hash)
     values ($1, $2, 0, 'hash')`, [round, type]);
  return { mediator, caseId, heir, heirId, assetId, roundId, proposal };
}

const setAmount = (f: { roundId: string; heirId: string; assetId: string }, amount: number) =>
  db.query("insert into valuations values ($1, $2, $3, $4)",
    [f.roundId, f.heirId, f.assetId, amount]);

beforeAll(async () => { db = await createTestDatabase(); }, 60_000);
afterAll(async () => { await db.close(); });
beforeEach(async () => { await db.exec("begin"); });
afterEach(async () => { await db.exec("rollback"); });

describe("access", () => {
  it("has exactly the tables in the contract, all with Row Level Security", async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`);
    expect(rows).toEqual(TABLES.map((relname) => ({ relname, relrowsecurity: true })));
  });

  it.each(["anon", "authenticated"])("gives %s no write access to any table", async (role) => {
    const { rows } = await db.query(
      `select t, p from unnest($1::text[]) t,
         unnest(array['insert','update','delete','truncate','references','trigger']) p
       where has_table_privilege($2, 'public.' || t, p)`, [TABLES, role]);
    expect(rows).toEqual([]);
  });

  it.each(["anon", "authenticated"])("stops %s reading invites and values", async (role) => {
    await setAmount(await createFamily(), 500);
    for (const table of ["invites", "valuations"]) {
      await db.exec(`savepoint s; set local role ${role}`);
      // Until read rules exist this is refused outright.
      await expect(db.query(`select * from ${table}`)).rejects.toThrow(/permission denied/);
      await db.exec("rollback to s; reset role");
    }
  });

  it("lets the server add history but never change it", async () => {
    const { caseId } = await createFamily();
    await db.exec("set local role service_role");
    await db.query("insert into events (case_id, action) values ($1, 'case_created')", [caseId]);
    await db.exec("savepoint s");
    await expect(db.query("update events set action = 'x'")).rejects.toThrow(/permission denied/);
    await db.exec("rollback to s");
    await expect(db.query("delete from events")).rejects.toThrow(/permission denied/);
  });

  it("does not open tables or functions that later migrations add", async () => {
    await db.exec(`create table later (id int);
      create function later_fn() returns int language sql as 'select 1'`);
    const { rows } = await db.query(
      `select has_table_privilege('authenticated', 'later', 'select') as t,
              has_function_privilege('authenticated', 'later_fn()', 'execute') as f`);
    expect(rows).toEqual([{ t: false, f: false }]);
  });
});

describe("rules inside the database", () => {
  it("allows five heirs and refuses a sixth", async () => {
    const { heir } = await createFamily();
    for (const position of [2, 3, 4, 5]) await heir(position);
    await expect(heir(6)).rejects.toThrow(/check constraint/);
  });

  it("accepts zero but refuses negative values", async () => {
    const family = await createFamily();
    await setAmount(family, 0);
    await db.exec("delete from valuations");
    await expect(setAmount(family, -1)).rejects.toThrow(/check constraint/);
  });

  it("keeps one value per round, heir and item", async () => {
    const family = await createFamily();
    await setAmount(family, 100);
    await expect(setAmount(family, 200)).rejects.toThrow(/duplicate key/);
  });

  it("refuses a zero or half-filled share", async () => {
    const { heirId } = await createFamily();
    for (const share of ["share_num = 0, share_den = 8", "share_num = 1",
      "share_num = 9, share_den = 8", "share_confirmed_at = now()"]) {
      await db.exec("savepoint s");
      await expect(db.query(`update heirs set ${share} where id = $1`, [heirId]))
        .rejects.toThrow(/check constraint/);
      await db.exec("rollback to s");
    }
  });

  it("keeps one vote per proposal and heir", async () => {
    const { heirId, roundId, proposal } = await createFamily();
    const vote = [await proposal(roundId), heirId];
    await db.query("insert into votes values ($1, $2, 'accept')", vote);
    await expect(db.query("insert into votes values ($1, $2, 'object')", vote))
      .rejects.toThrow(/duplicate key/);
  });

  it("allows a second round only after the first is closed", async () => {
    const { caseId, roundId, proposal } = await createFamily();
    const next = () => insertId("insert into rounds (case_id, number) values ($1, 2)", [caseId]);
    await db.exec("savepoint s");
    await expect(next()).rejects.toThrow(/duplicate key/);
    await db.exec("rollback to s");
    await db.query("update rounds set status = 'objected', voting_proposal_id = $1 where id = $2",
      [await proposal(roundId), roundId]);
    await expect(next()).resolves.toBeTruthy();
  });

  it("refuses to vote on an option from another round", async () => {
    const first = await createFamily();
    const other = await createFamily();
    await expect(db.query(
      "update rounds set status = 'voting', voting_proposal_id = $1 where id = $2",
      [await other.proposal(other.roundId), first.roundId])).rejects.toThrow(/foreign key/);
  });

  it("deletes everything in a case with the case, including history", async () => {
    const family = await createFamily();
    await setAmount(family, 100);
    await db.query("update rounds set status = 'voting', voting_proposal_id = $1 where id = $2",
      [await family.proposal(family.roundId), family.roundId]);
    await db.query("insert into events (case_id, action) values ($1, 'x')", [family.caseId]);
    await db.exec("set local role service_role");
    await db.query("delete from cases where id = $1", [family.caseId]);
    const { rows } = await db.query(
      "select (select count(*)::int from events) e, (select count(*)::int from valuations) v");
    expect(rows).toEqual([{ e: 0, v: 0 }]);
  });
});
