import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const CASE_ID = "7d1f8f0e-3a53-4f0b-9a2c-0d6a5b7c1e21";
const state = vi.hoisted(() => ({
  userId: null as string | null,
  caseRow: null as unknown,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: state.userId ? { claims: { sub: state.userId } } : null }),
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => ({ data: state.caseRow, error: null }),
  };
  return { createAdminClient: () => ({ from: () => query }) };
});

const { requireHeir, requireMediator, requireMember } = await import("@/lib/supabase/guards");
const { ApiError, handleRoute, readBody } = await import("@/lib/supabase/api");

beforeEach(() => {
  state.userId = null;
  state.caseRow = {
    mediator_id: "mediator",
    heirs: [{ id: "heir-1", user_id: "widow" }, { id: "heir-2", user_id: null }],
  };
});

describe("who may do what in a case", () => {
  it("refuses a visitor who is not signed in", async () => {
    await expect(requireMember(CASE_ID)).rejects.toMatchObject({ code: "not_signed_in" });
  });

  it("refuses someone from outside the case", async () => {
    state.userId = "stranger";
    await expect(requireMember(CASE_ID)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("does not let the mediator act as an heir", async () => {
    state.userId = "mediator";
    await expect(requireMediator(CASE_ID)).resolves.toMatchObject({ role: "mediator" });
    await expect(requireHeir(CASE_ID)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("does not let an heir act as the mediator", async () => {
    state.userId = "widow";
    await expect(requireHeir(CASE_ID)).resolves.toMatchObject({ heirId: "heir-1" });
    await expect(requireMediator(CASE_ID)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("answers not found for a missing case or a broken id", async () => {
    state.userId = "widow";
    await expect(requireMember("not-an-id")).rejects.toMatchObject({ code: "not_found" });
    state.caseRow = null;
    await expect(requireMember(CASE_ID)).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("route errors", () => {
  it("uses the shared error form and status", async () => {
    const response = await handleRoute(async () => { throw new ApiError("conflict"); })();
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "conflict", message: expect.any(String) },
    });
  });

  it("answers 400 for a wrong or broken body", async () => {
    const route = handleRoute(async (request: Request) =>
      Response.json(await readBody(request, z.object({ amount: z.int() }))));
    for (const body of ['{"amount":"x"}', "{broken"]) {
      const response = await route(new Request("http://test", { method: "POST", body }));
      expect(response.status).toBe(400);
    }
  });

  it("never shows or logs a private amount from a database error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handleRoute(async () => {
      throw { name: "PostgrestError", code: "23514", message: "Failing row contains (3600000)" };
    })();
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("3600000");
    expect(JSON.stringify(log.mock.calls)).not.toContain("3600000");
    log.mockRestore();
  });
});
