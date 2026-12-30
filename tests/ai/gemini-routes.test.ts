import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import expected from "@/lib/ai/samples/expected.json";
import { addDemoFamily, post, server, sql, startDatabase, withId, type TestFamily } from "../fixtures/route-test";

const storage = vi.hoisted(() => ({ paths: [] as string[], missing: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", async () => {
  const { createTestAdminClient } = await import("../fixtures/route-test");
  return {
    createAdminClient: () => Object.defineProperty(createTestAdminClient(), "storage", {
      value: { from: () => ({
        download: async (path: string) => {
          storage.paths.push(path);
          return storage.missing ? { data: null, error: new Error("none") }
            : { data: new Blob(["photo"], { type: "image/jpeg" }), error: null };
        },
      }) },
    }),
  };
});
vi.mock("@/lib/supabase/server", async () => ({
  createClient: (await import("../fixtures/route-test")).createTestUserClient,
}));

const extract = await import("@/app/api/assets/extract/route");
const assets = await import("@/app/api/assets/route");
const explain = await import("@/app/api/proposals/[id]/explain/route");
const invite = await import("@/app/api/heirs/[id]/invite/route");
const accept = await import("@/app/api/invites/accept/route");
const solve = await import("@/app/api/rounds/[id]/solve/route");

const gemini = vi.fn();
const says = (text: string) => gemini.mockImplementation(async () =>
  Response.json({ candidates: [{ content: { parts: [{ text }] } }] }));
let family: TestFamily;

beforeAll(startDatabase, 60_000);
beforeEach(async () => {
  vi.stubEnv("GEMINI_API_KEY", "key");
  vi.stubEnv("GEMINI_MODEL", "model");
  vi.stubEnv("INPUT_HASH_SECRET", "secret");
  vi.stubGlobal("fetch", gemini);
  storage.paths = [];
  storage.missing = false;
  family = await addDemoFamily();
  server.userId = family.mediator;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  gemini.mockReset();
});

const read = (body: object = {}) =>
  extract.POST(post({ caseId: family.caseId, photoPath: `${family.caseId}/a1.jpg`, ...body }));

describe("reading a photo", () => {
  const items = expected["sample-2-note.png"].map((i) =>
    ({ type: i.type, name: i.name, dagNo: i.dag_no, areaDecimal: i.area_decimal }));

  it("gives a draft and saves nothing", async () => {
    says(JSON.stringify({ items }));
    const before = await sql("select count(*) from assets");
    const response = await read();
    expect(await response.json()).toEqual({ draft: { items } });
    expect(await sql("select count(*) from assets")).toEqual(before);
  });

  it("empties an impossible area and refuses broken output", async () => {
    says(JSON.stringify({ items: [{ ...items[0], areaDecimal: -4 }] }));
    expect((await (await read()).json()).draft.items[0].areaDecimal).toBeNull();
    for (const bad of ["not json", "{}", JSON.stringify({ items: [{ ...items[0], type: "castle" }] })]) {
      says(bad);
      expect((await read()).status).toBe(409);
    }
  });

  it("never opens another case's photo", async () => {
    const other = await addDemoFamily();
    for (const photoPath of [`${other.caseId}/a.jpg`, "a.jpg", `${family.caseId}/../${other.caseId}/a.jpg`]) {
      expect((await read({ photoPath })).status).toBe(400);
    }
    expect((await read({ caseId: other.caseId, photoPath: `${other.caseId}/a.jpg` })).status).toBe(403);
    server.userId = null;
    expect((await read()).status).toBe(401);
    expect(storage.paths).toEqual([]);
  });

  it("gives a clear refusal without a key, a photo or a draft case, and after too many tries", async () => {
    storage.missing = true;
    expect((await read()).status).toBe(404);
    storage.missing = false;
    vi.stubEnv("GEMINI_API_KEY", "");
    expect((await read()).status).toBe(409);
    expect(gemini).not.toHaveBeenCalled();
    vi.stubEnv("GEMINI_API_KEY", "key");
    says(JSON.stringify({ items: [] }));
    for (let i = 0; i < 10; i++) expect((await read()).status).toBe(200);
    expect((await read()).status).toBe(409);
    expect(gemini).toHaveBeenCalledTimes(10);
    await sql("update cases set status = 'stopped' where id = $1", [family.caseId]);
    expect((await read()).status).toBe(409);
  });

  it("saves a draft only with its own photo, and never already confirmed", async () => {
    const item = { caseId: family.caseId, type: "shop", name: "দোকান", source: "ai_draft" };
    expect((await assets.POST(post({ ...item, confirmed: true }))).status).toBe(400);
    expect((await assets.POST(post({ ...item, photoPath: `${family.stranger}/a.jpg` }))).status).toBe(400);
    const response = await assets.POST(post({ ...item, photoPath: `${family.caseId}/a1.jpg` }));
    expect((await response.json()).asset).toMatchObject({
      source: "ai_draft", confirmed: false, photoPath: `${family.caseId}/a1.jpg`,
    });
  });
});

describe("explaining an option", () => {
  async function solved() {
    family = await addDemoFamily({ shares: true, round: true, values: true });
    server.userId = family.mediator;
    return (await (await solve.POST(post(), withId(family.roundId))).json()).proposalIds[0] as string;
  }
  const ask = async (id: string) => (await explain.POST(post(), withId(id))).json();
  const GOOD = "স্ত্রী ক পাবেন homestead এবং দেবেন ১৫,৩৯,৩৭৫ টাকা। ছেলে খ পাবেন road_plot এবং পাবেন ১৮,৬৯,৭৫০ টাকা। " +
    "ছেলে গ পাবেন paddy_a ও paddy_b এবং পাবেন ১৯,৩৯,৭৫০ টাকা। মেয়ে ঘ পাবেন pond ও shop এবং দেবেন ২২,৭০,১২৫ টাকা।";

  it("saves a matching text, so Gemini is asked only once", async () => {
    const id = await solved();
    says(GOOD);
    const first = await ask(id);
    expect(first.source).toBe("ai");
    expect(first.explanationBn).toContain("widow পাবেন homestead");
    server.userId = family.heirs[0].userId;
    expect(await ask(id)).toEqual(first);
    expect(gemini).toHaveBeenCalledTimes(1);
  });

  it("never sends a private value", async () => {
    const id = await solved();
    says(GOOD);
    await ask(id);
    const sent = gemini.mock.calls[0][1].body as string;
    for (const secret of ["3600000", "৩৬,০০,০০০", "১,২০,০০,০০০", "১৫,০০,০০০"]) expect(sent).not.toContain(secret);
  });

  it("uses the fixed text when Gemini is off, fails or is wrong, and does not save it", async () => {
    const id = await solved();
    says(GOOD.replace("২২,৭০,১২৫", "২২,৭০,১২৬"));
    const wrong = await ask(id);
    gemini.mockRejectedValue(new Error("down"));
    const down = await ask(id);
    vi.stubEnv("GEMINI_API_KEY", "");
    const off = await ask(id);
    expect([wrong.source, down.source, off.source]).toEqual(["template", "template", "template"]);
    expect(off.explanationBn).toContain("২২,৭০,১২৫ টাকা");
    expect(await sql("select explanation_bn from proposals where id = $1", [id])).toEqual([{ explanation_bn: null }]);
  });

  it("refuses a stranger", async () => {
    const id = await solved();
    server.userId = family.stranger;
    expect((await explain.POST(post(), withId(id))).status).toBe(403);
  });
});

describe("a new invite link", () => {
  it("replaces the old one, only for the mediator and only before the heir joins", async () => {
    const heir = family.heirs[0];
    expect((await invite.POST(post(), withId(heir.id))).status).toBe(409);
    await sql("update heirs set user_id = null where id = $1", [heir.id]);
    await sql("insert into invites (heir_id, token_hash) values ($1, 'old')", [heir.id]);
    server.userId = family.heirs[1].userId;
    expect((await invite.POST(post(), withId(heir.id))).status).toBe(403);

    server.userId = family.mediator;
    const { url } = await (await invite.POST(post(), withId(heir.id))).json();
    expect(await sql("select 1 from invites where token_hash = 'old'")).toEqual([]);
    server.userId = heir.userId;
    const joined = await accept.POST(post({ token: new URL(url).searchParams.get("invite") }));
    expect(await joined.json()).toEqual({ caseId: family.caseId });
    server.userId = family.mediator;
    expect((await invite.POST(post(), withId(heir.id))).status).toBe(409);
  });
});
