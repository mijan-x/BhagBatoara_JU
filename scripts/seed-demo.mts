/**
 * Creates the made-up demo family: one mediator, four heirs, six items.
 *
 *   npm run seed:demo                   shares and items, no round yet
 *   npm run seed:demo -- --with-values  also opens round one with every value
 *
 * Add --reset to delete the demo family's case first, with its photos, rounds
 * and votes. No other case and no login account is touched.
 *
 * Reads .env.local. Needs ALLOW_DEMO_SEED=true and DEMO_PASSWORD.
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/supabase/database.types";

const LAKH = 100_000;
const CASE_TITLE = "নমুনা পরিবার (Demo)";
const EMAIL_DOMAIN = "demo.bhag-batoara.example";

const ITEMS = [
  { type: "homestead", name: "বসতভিটা" },
  { type: "plot", name: "রাস্তার পাশের জমি" },
  { type: "pond", name: "পুকুর" },
  { type: "agricultural", name: "ধানিজমি ক" },
  { type: "agricultural", name: "ধানিজমি খ" },
  { type: "shop", name: "দোকান" },
] as const;

const HEIRS = [
  { login: "widow", name: "বিধবা", relation: "wife", share: [1, 8], lakh: [36, 28, 10, 14, 12, 20] },
  { login: "son1", name: "বড় ছেলে", relation: "son", share: [7, 20], lakh: [30, 46, 8, 16, 14, 26] },
  { login: "son2", name: "ছোট ছেলে", relation: "son", share: [7, 20], lakh: [26, 34, 12, 24, 22, 24] },
  { login: "daughter", name: "মেয়ে", relation: "daughter", share: [7, 40], lakh: [24, 30, 20, 14, 12, 34] },
] as const;

if (process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("Stopped. Set ALLOW_DEMO_SEED=true in .env.local to add the demo family.");
  process.exit(1);
}

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    console.error(`Stopped. ${name} is missing from .env.local.`);
    process.exit(1);
  }
  return value;
}

const password = requireEnv("DEMO_PASSWORD");
if (password.length < 12) {
  console.error("Stopped. DEMO_PASSWORD needs at least 12 characters.");
  process.exit(1);
}

const supabase = createClient<Database>(
  requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
  requireEnv("SUPABASE_SECRET_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);

function unwrap<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}

async function getOrCreateUser(login: string) {
  const email = `${login}@${EMAIL_DOMAIN}`;
  const created = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.data.user) return created.data.user.id;
  if (created.error?.code !== "email_exists") throw created.error;

  const { data, error } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const existing = data.users.find((user) => user.email === email);
  if (!existing) throw new Error(`${email} exists but was not found.`);
  return existing.id;
}

async function addFamily(caseId: string, withValues: boolean) {
  const now = new Date().toISOString();
  const heirRows = [];
  for (const [index, heir] of HEIRS.entries()) {
    heirRows.push({
      case_id: caseId,
      user_id: await getOrCreateUser(heir.login),
      display_name: heir.name,
      relation: heir.relation,
      position: index + 1,
      share_num: heir.share[0],
      share_den: heir.share[1],
      share_confirmed_at: now,
    });
  }
  const heirs = unwrap(await supabase.from("heirs").insert(heirRows).select("id, position"));
  const assets = unwrap(
    await supabase
      .from("assets")
      .insert(ITEMS.map((item, i) => ({ ...item, case_id: caseId, confirmed: true, position: i + 1 })))
      .select("id, position"),
  );
  if (!withValues) return;

  const round = unwrap(
    await supabase.from("rounds").insert({ case_id: caseId, number: 1 }).select("id").single(),
  );
  const values = heirs.flatMap((heir) =>
    assets.map((asset) => ({
      round_id: round.id,
      heir_id: heir.id,
      asset_id: asset.id,
      amount: HEIRS[heir.position - 1].lakh[asset.position - 1] * LAKH,
    })),
  );
  unwrap(await supabase.from("valuations").insert(values).select("round_id"));
  unwrap(await supabase.from("cases").update({ status: "active" }).eq("id", caseId).select("id"));
}

async function main() {
  const withValues = process.argv.includes("--with-values");
  const mediatorId = await getOrCreateUser("mediator");

  const existing = unwrap(
    await supabase.from("cases").select("id").eq("mediator_id", mediatorId).eq("title", CASE_TITLE),
  );
  if (existing.length > 0 && process.argv.includes("--reset")) {
    const documents = supabase.storage.from("documents");
    for (const { id } of existing) {
      const files = unwrap(await documents.list(id, { limit: 1000 }));
      if (files.length > 0) unwrap(await documents.remove(files.map((file) => `${id}/${file.name}`)));
      unwrap(await supabase.from("cases").delete().eq("id", id).select("id"));
    }
    console.log("The old demo case was deleted.");
  } else if (existing.length > 0) {
    console.log(`The demo family is already there. Nothing changed. Case: ${existing[0].id}`);
    return;
  }

  const demoCase = unwrap(
    await supabase
      .from("cases")
      .insert({ title: CASE_TITLE, mediator_id: mediatorId, precheck_passed_at: new Date().toISOString() })
      .select("id")
      .single(),
  );
  try {
    await addFamily(demoCase.id, withValues);
  } catch (error) {
    // Remove the half-made case so the script can be run again.
    await supabase.from("cases").delete().eq("id", demoCase.id);
    throw error;
  }

  console.log(`Demo family added. Case: ${demoCase.id}`);
  console.log("Sign in with DEMO_PASSWORD and one of these:");
  for (const login of ["mediator", ...HEIRS.map((heir) => heir.login)]) {
    console.log(`  ${login}@${EMAIL_DOMAIN}`);
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
