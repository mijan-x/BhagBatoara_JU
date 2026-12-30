/**
 * Checks the privacy promise on the real Supabase project, signed in as real
 * demo accounts. Run `npm run seed:demo -- --with-values` first.
 *
 *   npm run check:privacy
 *
 * Reads .env.local. It never prints a value or a key. It adds one temporary
 * account and one tiny photo, and removes both at the end.
 */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/supabase/database.types";

const EMAIL_DOMAIN = "demo.bhag-batoara.example";
const HEIRS = ["widow", "son1", "son2", "daughter"];
const TABLES = [
  "cases", "heirs", "invites", "assets", "rounds", "valuations",
  "proposals", "allocations", "transfers", "votes", "events",
] as const;

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing from .env.local.`);
  return value;
}
const url = env("NEXT_PUBLIC_SUPABASE_URL");
const password = env("DEMO_PASSWORD");
const newClient = (key: string) =>
  createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = newClient(env("SUPABASE_SECRET_KEY"));
const newVisitor = () => newClient(env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"));
type Client = ReturnType<typeof newVisitor>;

let failed = 0;
function check(name: string, passed: boolean) {
  if (!passed) failed++;
  console.log(`${passed ? "ok  " : "FAIL"}  ${name}`);
}
/** 42501 means that the database itself refused. */
const refused = (result: { error: { code?: string } | null }) => result.error?.code === "42501";

async function signIn(login: string) {
  const client = newVisitor();
  const { error } = await client.auth.signInWithPassword({ email: `${login}@${EMAIL_DOMAIN}`, password });
  if (error) throw new Error(`${login} could not sign in: ${error.message}`);
  return client;
}

async function checkWrites(who: string, client: Client) {
  const id = randomUUID(); // matches nothing, so even a broken rule changes no real data
  const row = { round_id: id, heir_id: id, asset_id: id, amount: 1 };
  const vote = { proposal_id: id, heir_id: id, decision: "accept" as const };
  const results = await Promise.all([
    client.from("valuations").insert(row),
    client.from("valuations").update({ amount: 1 }).eq("round_id", id),
    client.from("valuations").delete().eq("round_id", id),
    client.from("votes").insert(vote),
    client.from("votes").update({ decision: "accept" }).eq("proposal_id", id),
    client.from("votes").delete().eq("proposal_id", id),
    client.rpc("save_valuations", { p_round_id: id, p_heir_id: id, p_values: [] }),
    client.rpc("cast_vote", { p_proposal_id: id, p_heir_id: id, p_decision: "accept", p_reason: "" }),
  ]);
  check(`${who} cannot change values or votes directly`, results.every(refused));
}

async function main() {
  const outsiderLogin = `outsider-${randomUUID().slice(0, 8)}`;
  const outsiderAccount = await admin.auth.admin.createUser({
    email: `${outsiderLogin}@${EMAIL_DOMAIN}`, password, email_confirm: true,
  });
  if (outsiderAccount.error) throw outsiderAccount.error;
  const photos: string[] = [];

  try {
    const visitor = newVisitor();
    const reads = await Promise.all(TABLES.map((table) => visitor.from(table).select("*").limit(1)));
    check("a signed-out visitor can read no table", reads.every(refused));

    const mediator = await signIn("mediator");
    const mediatorCases = await mediator.from("cases").select("id, heirs(id)");
    const demo = mediatorCases.data?.find((c) => c.heirs.length === HEIRS.length);
    if (!demo) throw new Error("The demo family was not found. Run: npm run seed:demo -- --with-values");
    const mediatorValues = await mediator.from("valuations").select("heir_id");
    check("the mediator sees no values", !mediatorValues.error && mediatorValues.data.length === 0);
    check("nobody can read invites", refused(await mediator.from("invites").select("heir_id")));
    check("the input hash is hidden", refused(await mediator.from("proposals").select("input_hash")));
    await checkWrites("the mediator", mediator);

    for (const login of HEIRS) {
      const heir = await signIn(login);
      const { data: auth } = await heir.auth.getUser();
      const own = await heir.from("heirs").select("id").eq("user_id", auth.user!.id);
      const ownIds = own.data?.map((h) => h.id) ?? [];
      const values = await heir.from("valuations").select("heir_id");
      if (values.data?.length === 0) {
        throw new Error("There are no values to check. Run: npm run seed:demo -- --reset --with-values");
      }
      check(`${login} sees only their own values`,
        !values.error && ownIds.length > 0 && values.data.every((v) => ownIds.includes(v.heir_id)));
      await checkWrites(login, heir);
    }

    const outsider = await signIn(outsiderLogin);
    const seen = await Promise.all(TABLES.filter((t) => t !== "invites").map((table) =>
      outsider.from(table).select(table === "proposals" ? "id" : "*").limit(1)));
    check("someone from outside the family sees nothing", seen.every((r) => !r.error && r.data.length === 0));

    const path = `${demo.id}/check-${randomUUID()}.png`;
    const blocked = `${demo.id}/check-${randomUUID()}.png`;
    photos.push(path, blocked);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const send = (client: Client, to: string) =>
      client.storage.from("documents").upload(to, png, { contentType: "image/png" });
    check("an outsider cannot upload a photo to the case", (await send(outsider, blocked)).error !== null);
    check("a member can upload a photo", (await send(mediator, path)).error === null);
    check("a member can view it", (await mediator.storage.from("documents").download(path)).error === null);
    for (const [who, client] of [["an outsider", outsider], ["a signed-out visitor", visitor]] as const) {
      check(`${who} cannot view it`, (await client.storage.from("documents").download(path)).error !== null);
    }
  } finally {
    if (photos.length > 0) await admin.storage.from("documents").remove(photos);
    await admin.auth.admin.deleteUser(outsiderAccount.data.user.id);
  }

  console.log(failed === 0 ? "\nAll privacy checks passed." : `\n${failed} check(s) FAILED. Do not use the site until this is fixed.`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error("Could not finish the check:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
