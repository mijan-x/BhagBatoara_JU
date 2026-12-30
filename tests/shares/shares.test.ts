import { describe, expect, it } from "vitest";
import type { Relation } from "@/lib/contracts";
import {
  calculateShares, checkManualShares, checkPrecheck, sharesAddUpToOne,
  type FamilyFacts, type Precheck,
} from "@/lib/shares";
import { demoInput, demoRelations } from "../fixtures/demo-family";

const COVERED: FamilyFacts = {
  muslimFamily: true,
  livingParentOrGrandparent: false,
  childDiedLeavingChildren: false,
};
const READY: Precheck = {
  debtsSettled: true,
  funeralCostsSettled: true,
  willSettled: true,
  minorHeir: false,
  ownershipDisputed: false,
};

describe("automatic shares", () => {
  it("gives the demo family its shares", () => {
    expect(calculateShares(demoRelations, COVERED)).toEqual(
      demoInput.heirs.map((h) => ({ num: h.shareNum, den: h.shareDen })));
  });

  it.each<[Relation[], [number, number][]]>([
    [["husband", "son"], [[1, 4], [3, 4]]],
    [["wife", "son"], [[1, 8], [7, 8]]],
    [["husband", "son", "daughter"], [[1, 4], [1, 2], [1, 4]]],
    // The answer follows the saved order of the heirs.
    [["daughter", "wife", "son"], [[7, 24], [1, 8], [7, 12]]],
    [["wife", "son", "daughter", "daughter", "daughter"],
      [[1, 8], [7, 20], [7, 40], [7, 40], [7, 40]]],
  ])("%j", (relations, expected) => {
    expect(calculateShares(relations, COVERED)).toEqual(
      expected.map(([num, den]) => ({ num, den })));
  });

  it("adds up to one, with each son getting twice a daughter's part", () => {
    for (const spouse of ["wife", "husband"] as const) {
      for (let sons = 1; sons <= 4; sons++) {
        for (let daughters = 0; sons + daughters <= 4; daughters++) {
          const shares = calculateShares(
            [spouse, ...Array(sons).fill("son"), ...Array(daughters).fill("daughter")], COVERED)!;
          expect(sharesAddUpToOne(shares)).toBe(true);
          if (daughters > 0) {
            const son = shares[1];
            const daughter = shares[1 + sons];
            expect(son.num * daughter.den).toBe(2 * daughter.num * son.den);
          }
        }
      }
    }
  });

  it.each<[string, Relation[]]>([
    ["no spouse", ["son", "daughter"]],
    ["two wives", ["wife", "wife", "son"]],
    ["a wife and a husband", ["wife", "husband", "son"]],
    ["no son", ["wife", "daughter"]],
    ["no children", ["wife"]],
    ["another relative", ["wife", "son", "other"]],
    ["nobody", []],
  ])("does not guess for a family with %s", (_name, relations) => {
    expect(calculateShares(relations, COVERED)).toBeNull();
  });

  it.each<Partial<FamilyFacts>>([
    { muslimFamily: false },
    { livingParentOrGrandparent: true },
    { childDiedLeavingChildren: true },
  ])("does not guess when %j", (fact) => {
    expect(calculateShares(demoRelations, { ...COVERED, ...fact })).toBeNull();
  });
});

describe("manual shares", () => {
  it("accepts shares that make one whole and simplifies them", () => {
    expect(checkManualShares([{ num: 2, den: 4 }, { num: 1, den: 3 }, { num: 1, den: 6 }]))
      .toEqual([{ num: 1, den: 2 }, { num: 1, den: 3 }, { num: 1, den: 6 }]);
  });

  it.each([
    ["too little", [{ num: 1, den: 2 }, { num: 1, den: 3 }]],
    ["too much", [{ num: 1, den: 2 }, { num: 2, den: 3 }]],
    ["decimals that only look right", [{ num: 333_333, den: 1_000_000 }, { num: 2, den: 3 }]],
    ["a zero share", [{ num: 0, den: 1 }, { num: 1, den: 1 }]],
    ["a negative share", [{ num: -1, den: 2 }, { num: 3, den: 2 }]],
    ["a zero denominator", [{ num: 1, den: 0 }]],
    ["a decimal", [{ num: 0.5, den: 1 }, { num: 0.5, den: 1 }]],
    ["a number too big for the database", [{ num: 2_147_483_648, den: 2_147_483_648 }]],
    ["nobody", []],
    ["six heirs", Array(6).fill({ num: 1, den: 6 })],
  ])("rejects %s", (_name, shares) => {
    expect(checkManualShares(shares)).toBeNull();
  });
});

describe("checks before calculating", () => {
  it("continues when everything is settled", () => {
    expect(checkPrecheck(READY)).toEqual({ result: "continue", reasons: [] });
  });

  it.each(["debtsSettled", "funeralCostsSettled", "willSettled"] as const)(
    "waits until %s", (key) => {
      expect(checkPrecheck({ ...READY, [key]: false })).toEqual({ result: "wait", reasons: [key] });
    });

  it.each(["minorHeir", "ownershipDisputed"] as const)("stops the case for %s", (key) => {
    expect(checkPrecheck({ ...READY, [key]: true })).toEqual({ result: "stop", reasons: [key] });
  });

  it("stops rather than waits when both apply", () => {
    expect(checkPrecheck({ ...READY, debtsSettled: false, minorHeir: true }))
      .toEqual({ result: "stop", reasons: ["minorHeir"] });
  });
});
