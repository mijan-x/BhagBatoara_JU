import { describe, expect, it } from "vitest";
import { nextStep, type Situation } from "@/app/cases/[caseId]/next-step";

const heir = { name: "মেয়ে", hasShare: true, confirmed: true };
const own = { hasShare: true, confirmed: true, valuesSaved: false, voted: false };
const ready: Situation = {
  status: "draft", isMediator: true, heirs: [heir], own: null,
  assets: { total: 2, unconfirmed: 0 }, round: null,
};
const go = (change: Partial<Situation>) => {
  const { action } = nextStep({ ...ready, ...change });
  return typeof action === "object" ? action.link : action;
};
const asHeir = (change: Partial<typeof own>, rest: Partial<Situation> = {}) =>
  go({ isMediator: false, own: { ...own, ...change }, ...rest });
const active = (status: NonNullable<Situation["round"]>["status"], number = 1): Partial<Situation> =>
  ({ status: "active", round: { status, number } });

describe("the next step", () => {
  it("leads the mediator from shares to round one", () => {
    expect(go({ heirs: [{ ...heir, hasShare: false, confirmed: false }] })).toBe("heirs");
    expect(go({ assets: { total: 0, unconfirmed: 0 } })).toBe("assets");
    expect(go({ assets: { total: 2, unconfirmed: 1 } })).toBe("assets");
    expect(go({ heirs: [{ ...heir, confirmed: false }] })).toBeUndefined();
    expect(go({})).toBe("start_round");
  });

  it("never offers an heir the mediator's actions", () => {
    expect(asHeir({})).toBeUndefined();
    expect(asHeir({ confirmed: false })).toBe("heirs");
    // Also after round one has started, or the round could never be solved.
    expect(asHeir({ confirmed: false }, active("open"))).toBe("heirs");
  });

  it("follows the round", () => {
    expect([go(active("open")), go(active("locked")), go(active("voting"))]).toEqual(["options", "options", "vote"]);
    expect([asHeir({}, active("open")), asHeir({}, active("locked")), asHeir({}, active("voting"))])
      .toEqual(["values", "options", "vote"]);
  });

  it("ends when the case is agreed or stopped", () => {
    expect(go({ status: "agreed", round: { status: "accepted", number: 1 } })).toBe("summary");
    expect(go({ status: "stopped" })).toBeUndefined();
  });
});
