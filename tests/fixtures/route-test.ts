import type { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createTestDatabase } from "../privacy/test-database";
import { demoInput, demoRelations } from "./demo-family";
import { answer } from "./local-supabase";

/** What the mocked Supabase clients share with the tests. */
export const server = {
  db: undefined as unknown as PGlite,
  userId: null as string | null,
  /** Return an error to make matching requests fail, as if the database broke. */
  breakIf: (() => false) as (method: string, path: string) => boolean,
};

export const createTestAdminClient = () =>
  createClient<Database>("http://localhost:54321", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        if (server.breakIf(request.method, new URL(request.url).pathname)) {
          return Response.json({ code: "XX000", message: "broken on purpose" }, { status: 400 });
        }
        return answer(server.db, request, { role: "service_role" });
      },
    },
  });

export const createTestUserClient = async () => ({
  auth: {
    getClaims: async () => ({ data: server.userId ? { claims: { sub: server.userId } } : null }),
  },
});

export async function startDatabase() {
  server.db = await createTestDatabase();
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
  return (await server.db.query<T>(text, params)).rows;
}

export type TestFamily = Awaited<ReturnType<typeof addDemoFamily>>;

/** The made-up demo family in the database, in saved order. */
export async function addDemoFamily({ shares = false, round = false, values = false } = {}) {
  const newId = async (text: string, params: unknown[] = []) =>
    (await sql<{ id: string }>(`${text} returning id`, params))[0].id;
  const newUser = () => newId("insert into auth.users values (gen_random_uuid())");

  const mediator = await newUser();
  const stranger = await newUser();
  const caseId = await newId(
    `insert into cases (title, mediator_id, status, precheck_passed_at)
     values ('Demo', $1, $2, case when $3 then now() end)`, [mediator, round ? "active" : "draft", shares]);
  const heirs: { id: string; userId: string }[] = [];
  for (const [i, relation] of demoRelations.entries()) {
    const userId = await newUser();
    const { shareNum, shareDen } = demoInput.heirs[i];
    heirs.push({
      userId,
      id: await newId(
        `insert into heirs (case_id, user_id, display_name, relation, position, share_num, share_den, share_confirmed_at)
         values ($1, $2, $3, $4, $5, $6, $7, case when $8 then now() end)`,
        [caseId, userId, demoInput.heirs[i].id, relation, i + 1,
          shares ? shareNum : null, shares ? shareDen : null, shares]),
    });
  }
  const assets: string[] = [];
  for (const [i, asset] of demoInput.assets.entries()) {
    assets.push(await newId(
      `insert into assets (case_id, type, name, confirmed, position) values ($1, 'plot', $2, true, $3)`,
      [caseId, asset.id, i + 1]));
  }
  const roundId = round ? await newId("insert into rounds (case_id, number) values ($1, 1)", [caseId]) : "";
  if (values) {
    for (const [i, heir] of heirs.entries()) {
      for (const [j, asset] of assets.entries()) {
        await sql("insert into valuations values ($1, $2, $3, $4)",
          [roundId, heir.id, asset, demoInput.values[demoInput.heirs[i].id][demoInput.assets[j].id]]);
      }
    }
  }
  return { mediator, stranger, caseId, heirs, assets, roundId };
}

export const post = (body?: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

export const withId = (id: string) => ({ params: Promise.resolve({ id }) });
