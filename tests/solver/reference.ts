import type { SolveInput } from "@/lib/contracts";

/**
 * A slow second solver for checking the real one. It follows the written rules
 * one by one with plain fractions, and shares no code with lib/solver.
 */
type Q = { n: bigint; d: bigint }; // d is always positive

type Candidate = { code: number; owners: number[]; cash: Q[]; total: Q; paid: Q };

const ZERO = BigInt(0);
const ONE = BigInt(1);
const q = (n: number | bigint, d: number | bigint = 1): Q => ({ n: BigInt(n), d: BigInt(d) });
const add = (a: Q, b: Q): Q => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
const neg = (a: Q): Q => ({ n: -a.n, d: a.d });
const mul = (a: Q, b: Q): Q => ({ n: a.n * b.n, d: a.d * b.d });
const cmp = (a: Q, b: Q) => {
  const difference = a.n * b.d - b.n * a.d;
  return difference < ZERO ? -1 : difference > ZERO ? 1 : 0;
};
const sum = (list: Q[]) => list.reduce(add, q(0));

function floor(a: Q) {
  const rest = ((a.n % a.d) + a.d) % a.d;
  return (a.n - rest) / a.d;
}

function round(cash: Q[]) {
  const down = cash.map(floor);
  let leftover = -down.reduce((a, b) => a + b, ZERO);
  return down.map((amount, i) => {
    const wasRounded = cmp(q(amount), cash[i]) !== 0;
    if (leftover === ZERO || !wasRounded) return Number(amount);
    leftover -= ONE;
    return Number(amount + ONE);
  });
}

export function referenceSolve({ heirs, assets, values }: SolveInput) {
  const shares = heirs.map((h) => q(h.shareNum, h.shareDen));
  const minimums = heirs.map((h, i) =>
    mul(shares[i], sum(assets.map((a) => q(values[h.id][a.id])))));
  const needed = sum(minimums);

  const workable: Candidate[] = [];
  for (let code = 0; code < heirs.length ** assets.length; code++) {
    // Item 1 is the most significant digit, so codes run in saved order.
    const owners = assets.map((_, i) =>
      Math.floor(code / heirs.length ** (assets.length - 1 - i)) % heirs.length);
    const own = heirs.map((h, i) =>
      sum(assets.filter((_, j) => owners[j] === i).map((a) => q(values[h.id][a.id]))));
    const total = sum(own);
    const extra = add(total, neg(needed));
    if (cmp(extra, q(0)) < 0) continue;
    const cash = heirs.map((_, i) =>
      add(add(minimums[i], mul(shares[i], extra)), neg(own[i])));
    workable.push({ code, owners, cash, total, paid: sum(cash.filter((c) => cmp(c, q(0)) > 0)) });
  }

  const pick = (compare: (a: Candidate, b: Candidate) => number) => {
    const best = [...workable].sort((a, b) => compare(a, b) || a.code - b.code)[0];
    return { owners: best.owners.map((i) => heirs[i].id), cash: round(best.cash) };
  };
  return {
    workable: workable.length,
    highestValue: pick((a, b) => cmp(b.total, a.total) || cmp(a.paid, b.paid)),
    leastCash: pick((a, b) => cmp(a.paid, b.paid) || cmp(b.total, a.total)),
  };
}
