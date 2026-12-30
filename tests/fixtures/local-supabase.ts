import type { PGlite, Transaction } from "@electric-sql/pglite";

/**
 * A small stand-in for Supabase's web API, for tests only. The real Supabase
 * client talks to it, and it answers from the in-memory Postgres that has the
 * real migrations. It knows only the kinds of request this app makes and
 * refuses the rest, so a test cannot pass by accident.
 */
export type Caller = { role: "service_role" } | { role: "authenticated"; userId: string };

const name = (text: string) => {
  if (!/^[a-z_]+$/.test(text)) throw new Error(`Not supported in tests: ${text}`);
  return `"${text}"`;
};

function columns(table: string, select: string | null) {
  if (!select) return "*";
  return select.split(/,(?![^(]*\))/).map((part) => {
    const child = /^(\w+)\((.+)\)$/.exec(part);
    if (!child) return part === "*" ? "*" : `t.${name(part)}`;
    // A list of child rows, such as `heirs(id,user_id)` read from `cases`.
    const fields = child[2].split(",").map((f) => `'${f}', c.${name(f)}`).join(", ");
    return `(select coalesce(json_agg(json_build_object(${fields})), '[]') from public.${name(child[1])} c
      where c.${name(`${table.replace(/s$/, "")}_id`)} = t.id) as ${name(child[1])}`;
  }).join(", ");
}

async function run(tx: Transaction, request: Request, url: URL) {
  const [, table] = /^\/rest\/v1\/(\w+)$/.exec(url.pathname) ?? [];
  const params: unknown[] = [];
  const bind = (value: unknown) => `$${params.push(value)}`;
  const where: string[] = [];
  let order = "";
  let limit = "";
  for (const [key, value] of url.searchParams) {
    if (["select", "columns", "on_conflict"].includes(key)) continue;
    if (key === "order") {
      const [column, direction = "asc"] = value.split(".");
      order = ` order by t.${name(column)} ${direction === "desc" ? "desc" : "asc"}`;
    } else if (key === "limit") limit = ` limit ${Number(value)}`;
    else if (value === "is.null") where.push(`t.${name(key)} is null`);
    else if (value.startsWith("eq.")) where.push(`t.${name(key)}::text = ${bind(value.slice(3))}`);
    else if (value.startsWith("in.(")) {
      const list = value.slice(4, -1).split(",").map((v) => v.replace(/^"|"$/g, ""));
      where.push(`t.${name(key)}::text = any(${bind(list)}::text[])`);
    } else throw new Error(`Not supported in tests: ${key}=${value}`);
  }
  const filter = where.length ? ` where ${where.join(" and ")}` : "";
  const target = `public.${name(table)}`;
  const fields = columns(table, url.searchParams.get("select"));
  const wantsRows = request.headers.get("prefer")?.includes("return=representation");
  const returning = wantsRows ? ` returning ${fields}` : "";

  if (request.method === "GET") {
    return (await tx.query(`select ${fields} from ${target} t${filter}${order}${limit}`, params)).rows;
  }
  if (!filter && request.method !== "POST") throw new Error("Refused: a change without a filter");
  if (request.method === "DELETE") {
    return (await tx.query(`delete from ${target} t${filter}${returning}`, params)).rows;
  }
  const body = await request.json();
  if (request.method === "PATCH") {
    const set = Object.entries(body).map(([key, value]) => `${name(key)} = ${bind(value)}`);
    return (await tx.query(`update ${target} t set ${set.join(", ")}${filter}${returning}`, params)).rows;
  }
  const rows: Record<string, unknown>[] = Array.isArray(body) ? body : [body];
  const keys = Object.keys(rows[0]);
  const conflict = url.searchParams.get("on_conflict") ??
    (request.headers.get("prefer")?.includes("merge-duplicates") ? "id" : null);
  const upsert = conflict
    ? ` on conflict (${name(conflict)}) do update set ${keys.map((k) => `${name(k)} = excluded.${name(k)}`).join(", ")}`
    : "";
  const tuples = rows.map((row) => `(${keys.map((k) => bind(row[k] ?? null)).join(", ")})`);
  return (await tx.query(
    `insert into ${target} as t (${keys.map(name).join(", ")}) values ${tuples.join(", ")}${upsert}${returning}`,
    params)).rows;
}

/** Answers one request as this caller. The access rules apply to `authenticated`. */
export async function answer(db: PGlite, request: Request, caller: Caller): Promise<Response> {
  const url = new URL(request.url);
  try {
    const result = await db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)",
        [caller.role === "authenticated" ? caller.userId : ""]);
      await tx.exec(`set local role ${caller.role}`);
      const [, fn] = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname) ?? [];
      if (!fn) return run(tx, request, url);
      const args = Object.entries(await request.json());
      const { rows } = await tx.query<{ result: unknown }>(
        `select public.${name(fn)}(${args.map(([k], i) => `${name(k)} => $${i + 1}`).join(", ")}) as result`,
        args.map(([, v]) => (typeof v === "object" && v !== null ? JSON.stringify(v) : v)));
      return rows[0].result;
    });
    if (request.headers.get("accept")?.includes("vnd.pgrst.object") && Array.isArray(result)) {
      if (result.length === 1) return Response.json(result[0]);
      return Response.json({ code: "PGRST116", message: "not one row", details: `${result.length} rows` },
        { status: 406 });
    }
    return Response.json(result ?? null);
  } catch (error) {
    const { code = "TEST", message } = error as { code?: string; message: string };
    return Response.json({ code, message }, { status: 400 });
  }
}
