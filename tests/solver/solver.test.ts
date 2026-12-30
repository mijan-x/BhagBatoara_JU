import { describe, expect, it } from "vitest";
import type { Division, SolveInput } from "@/lib/contracts";
import { solve, SolverInputError } from "@/lib/solver";
import { roundCash } from "@/lib/solver/round-cash";
import { searchDivisions } from "@/lib/solver/search";
import { demoExpected, demoInput } from "../fixtures/demo-family";
import { referenceSolve } from "./reference";

/** `rows[i][j]` is what heir i says item j is worth. Ids are h1, h2... and a1, a2... */
function family(shares: [number, number][], rows: number[][]): SolveInput {
  const assets = rows[0].map((_, j) => ({ id: `a${j + 1}` }));
  return {
    heirs: shares.map(([shareNum, shareDen], i) => ({ id: `h${i + 1}`, shareNum, shareDen })),
    assets,
    values: Object.fromEntries(rows.map((row, i) =>
      [`h${i + 1}`, Object.fromEntries(row.map((amount, j) => [`a${j + 1}`, amount]))])),
  };
}

/** Repeatable made-up numbers, so a failing family can be run again. */
function randomSource(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

function randomFamily(next: (below: number) => number, maxHeirs: number, maxAssets: number) {
  const heirCount = 1 + next(maxHeirs);
  const assetCount = 1 + next(maxAssets);
  const parts = Array.from({ length: heirCount }, () => 1 + next(9));
  const whole = parts.reduce((a, b) => a + b, 0);
  // Small ranges make ties. Large ones make awkward fractions of a taka.
  const range = [2, 4, 50, 9_999_999][next(4)];
  return family(
    parts.map((part) => [part, whole]),
    parts.map(() => Array.from({ length: assetCount }, () => next(range))));
}

/** Checks the promises made to the family. Returns nothing: it fails the test instead. */
function expectFair(input: SolveInput, division: Division) {
  const cash = input.heirs.map((h) => division.cash[h.id]);
  expect(cash.every(Number.isSafeInteger)).toBe(true);
  expect(cash.reduce((a, b) => a + b, 0)).toBe(0);
  expect(division.totalCash).toBe(cash.filter((c) => c > 0).reduce((a, b) => a + b, 0));
  expect(Object.keys(division.allocation)).toEqual(input.assets.map((a) => a.id));

  for (const { id, shareNum, shareDen } of input.heirs) {
    const amounts = input.assets.map((a) => ({ asset: a.id, amount: input.values[id][a.id] }));
    const ownTotal = amounts.reduce((a, b) => a + b.amount, 0);
    const received = amounts
      .filter((a) => division.allocation[a.asset] === id)
      .reduce((a, b) => a + b.amount, 0);
    // final > minimum - 1 taka, with both sides multiplied by the denominator
    const final = BigInt(received + division.cash[id]);
    expect((final + BigInt(1)) * BigInt(shareDen) > BigInt(shareNum) * BigInt(ownTotal)).toBe(true);
  }
}

describe("demo family", () => {
  it("gives exactly the expected Options A and B", () => {
    expect(solve(demoInput)).toEqual(demoExpected);
  });

  it("has 4,096 combinations, of which 1,580 are workable", () => {
    expect(searchDivisions(demoInput)).toMatchObject({ combinations: 4096, workable: 1580 });
  });

  it("gives the same answer every time and does not change its input", () => {
    const before = structuredClone(demoInput);
    expect(solve(demoInput)).toEqual(solve(demoInput));
    expect(demoInput).toEqual(before);
  });
});

describe("random families", () => {
  it("adds cash up to 0 and gives every heir their minimum", () => {
    const next = randomSource(2026);
    for (let i = 0; i < 1000; i++) {
      const input = randomFamily(next, 5, 5);
      const result = solve(input);
      expectFair(input, result.highestValue);
      expectFair(input, result.leastCash);
    }
  });

  it("agrees with a second solver written separately", () => {
    const next = randomSource(71);
    for (let i = 0; i < 400; i++) {
      const input = randomFamily(next, 4, 4);
      const { result, workable } = searchDivisions(input);
      const summary = (d: Division) => ({
        owners: input.assets.map((a) => d.allocation[a.id]),
        cash: input.heirs.map((h) => d.cash[h.id]),
      });
      expect({
        workable,
        highestValue: summary(result.highestValue),
        leastCash: summary(result.leastCash),
      }).toEqual(referenceSolve(input));
    }
  });
});

describe("special cases", () => {
  it("breaks a highest-value tie with less cash", () => {
    // Every split is worth 20. Giving each heir one item needs no cash.
    const { highestValue } = solve(family([[1, 2], [1, 2]], [[10, 10], [10, 10]]));
    expect(highestValue.totalCash).toBe(0);
    // Two splits need no cash, so saved order gives item 1 to heir 1.
    expect(highestValue.allocation).toEqual({ a1: "h1", a2: "h2" });
  });

  it("breaks a least-cash tie with the higher total", () => {
    // Giving item 1 to either heir needs the same cash. Heir 1 comes first in
    // saved order, but heir 2 values it more, so the total is higher.
    const { leastCash } = solve(family([[1, 2], [1, 2]], [[0, 0, 1], [1, 2, 1]]));
    expect(leastCash.allocation).toEqual({ a1: "h2", a2: "h2", a3: "h1" });
  });

  it("uses the saved order for the demo family's least-cash tie", () => {
    const swapped = { ...demoInput, assets: [...demoInput.assets].reverse() };
    const { leastCash } = solve(swapped);
    expect(leastCash.totalCash).toBe(demoExpected.leastCash.totalCash);
    expect(leastCash.allocation).not.toEqual(demoExpected.leastCash.allocation);
  });

  it("handles equal values", () => {
    const input = family([[1, 3], [1, 3], [1, 3]], Array(3).fill([500, 500, 500]));
    const { highestValue, leastCash } = solve(input);
    expect(leastCash.allocation).toEqual({ a1: "h1", a2: "h2", a3: "h3" });
    expect(leastCash.cash).toEqual({ h1: 0, h2: 0, h3: 0 });
    expect(highestValue.allocation).toEqual(leastCash.allocation);
  });

  it("handles all-zero values", () => {
    const { highestValue, leastCash } = solve(family([[1, 2], [1, 2]], [[0, 0], [0, 0]]));
    expect(highestValue.allocation).toEqual({ a1: "h1", a2: "h1" });
    expect(highestValue.cash).toEqual({ h1: 0, h2: 0 });
    expect(leastCash).toEqual({ ...highestValue, type: "least_cash" });
  });

  it("handles one item, where both options are the same", () => {
    const { highestValue, leastCash } = solve(family([[1, 4], [3, 4]], [[1000], [800]]));
    // Minimums 250 and 600, extra 150. Heir 1 ends with 287.5 and heir 2 with 712.5.
    expect(highestValue.allocation).toEqual({ a1: "h1" });
    expect(highestValue.cash).toEqual({ h1: -712, h2: 712 });
    expect(leastCash).toEqual({ ...highestValue, type: "least_cash" });
  });

  it("handles one heir", () => {
    const { leastCash } = solve(family([[1, 1]], [[5, 7]]));
    expect(leastCash).toMatchObject({ allocation: { a1: "h1", a2: "h1" }, cash: { h1: 0 } });
  });

  it("stays exact at the largest amounts the database allows", () => {
    const max = 1_000_000_000_000;
    const input = family([[1, 3], [2, 3]], [Array(8).fill(max), Array(8).fill(max - 1)]);
    const { highestValue, leastCash } = solve(input);
    expectFair(input, highestValue);
    expectFair(input, leastCash);
  });
});

describe("rounding", () => {
  const halves = (...amounts: number[]) => roundCash(amounts.map(BigInt), BigInt(2)).map(Number);

  it("rounds negative amounts down, then gives out the leftover in position order", () => {
    expect(halves(-21, 21)).toEqual([-10, 10]); // -10.5 becomes -11, then gets the leftover
    expect(halves(-21, 7, 7, 7)).toEqual([-10, 4, 3, 3]);
  });

  it("does not move an amount that was already whole", () => {
    expect(halves(4, -21, 17)).toEqual([2, -10, 8]);
  });
});

describe("rejected input", () => {
  const code = (input: SolveInput) => {
    try {
      solve(input);
    } catch (error) {
      if (error instanceof SolverInputError) return error.code;
      throw error;
    }
    return "accepted";
  };
  const two: [number, number][] = [[1, 2], [1, 2]];

  it("rejects missing values", () => {
    const input = family(two, [[1, 2], [3, 4]]);
    delete input.values.h2.a2;
    expect(code(input)).toBe("missing_value");
    delete input.values.h2;
    expect(code(input)).toBe("missing_value");
  });

  it.each([[-1], [1.5], [NaN], [Infinity], [1_000_000_000_001]])(
    "rejects the amount %d without repeating it", (amount) => {
      const input = family(two, [[1], [amount]]);
      expect(code(input)).toBe("bad_value");
      expect(() => solve(input)).toThrow(/^bad_value$/);
    });

  it("rejects too many or no heirs and items", () => {
    expect(code(family(Array(6).fill([1, 6]), Array(6).fill([1])))).toBe("bad_heirs");
    expect(code({ heirs: [], assets: [{ id: "a1" }], values: {} })).toBe("bad_heirs");
    expect(code(family(two, Array(2).fill(Array(9).fill(1))))).toBe("bad_assets");
    expect(code(family(two, [[], []]))).toBe("bad_assets");
  });

  it("rejects the same heir or item twice", () => {
    const input = family(two, [[1, 1], [1, 1]]);
    expect(code({ ...input, heirs: [input.heirs[0], input.heirs[0]] })).toBe("bad_heirs");
    expect(code({ ...input, assets: [input.assets[0], input.assets[0]] })).toBe("bad_assets");
  });

  it("rejects shares that do not make one whole", () => {
    expect(code(family([[1, 2], [1, 3]], [[1], [1]]))).toBe("bad_shares");
    expect(code(family([[1, 2], [2, 3]], [[1], [1]]))).toBe("bad_shares");
    expect(code(family([[0, 1], [1, 1]], [[1], [1]]))).toBe("bad_shares");
    expect(code(family([[1, 0], [1, 1]], [[1], [1]]))).toBe("bad_shares");
  });
});

describe("largest case", () => {
  it("solves 5 heirs and 8 items", () => {
    const next = randomSource(5);
    const input = family(
      [[1, 8], [7, 24], [7, 24], [7, 48], [7, 48]],
      Array.from({ length: 5 }, () => Array.from({ length: 8 }, () => next(10_000_000))));
    const start = performance.now();
    const { result, combinations } = searchDivisions(input);
    console.info(`5 heirs and 8 items: ${Math.round(performance.now() - start)} ms`);
    expect(combinations).toBe(390_625);
    expectFair(input, result.highestValue);
    expectFair(input, result.leastCash);
  }, 30_000);
});
