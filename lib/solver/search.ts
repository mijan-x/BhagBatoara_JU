import type { Division, ProposalType, SolveInput, SolveResult } from "@/lib/contracts";
import { commonDenominator } from "@/lib/shares/fraction";
import { checkInput } from "./check-input";
import { roundCash } from "./round-cash";

const ZERO = BigInt(0);

type Candidate = {
  owners: number[]; // for each item, the position of the heir who receives it
  total: bigint; // taka, each item valued by its receiver
  cash: bigint[]; // exact, in parts of a taka
  paid: bigint; // sum of the positive cash, in the same parts
};

/**
 * Tries every division and keeps the best of each kind.
 *
 * To stay in whole numbers, shares are written as weight / whole with one
 * common `whole`, and cash is counted in parts of a taka: whole * whole parts
 * make one taka. Nothing is rounded until both winners are known.
 */
export function searchDivisions(input: SolveInput): {
  result: SolveResult;
  combinations: number;
  workable: number;
} {
  checkInput(input);
  const { heirs, assets } = input;
  const values = heirs.map((h) => assets.map((a) => BigInt(input.values[h.id][a.id])));

  const whole = commonDenominator(heirs.map((h) => ({ num: h.shareNum, den: h.shareDen })));
  const unit = whole * whole;
  const weights = heirs.map((h) => BigInt(h.shareNum) * (whole / BigInt(h.shareDen)));
  // minimum = share * own total, here multiplied by `whole`
  const minimums = values.map((row, i) => weights[i] * row.reduce((a, b) => a + b, ZERO));
  const needed = minimums.reduce((a, b) => a + b, ZERO);

  const owners: number[] = assets.map(() => 0);
  const received: bigint[] = heirs.map(() => ZERO); // by each heir's own values
  let combinations = 0;
  let workable = 0;
  let highestValue: Candidate | undefined;
  let leastCash: Candidate | undefined;

  function consider(total: bigint) {
    combinations++;
    const extra = total * whole - needed; // multiplied by `whole`
    if (extra < ZERO) return;
    workable++;

    // cash = minimum + share * extra - value received
    const cash = heirs.map((_, i) =>
      minimums[i] * whole + weights[i] * extra - received[i] * unit);
    const paid = cash.reduce((sum, amount) => (amount > ZERO ? sum + amount : sum), ZERO);

    // Divisions arrive in saved order, so a full tie keeps the earlier one.
    if (!highestValue || total > highestValue.total ||
        (total === highestValue.total && paid < highestValue.paid)) {
      highestValue = { owners: [...owners], total, cash, paid };
    }
    if (!leastCash || paid < leastCash.paid ||
        (paid === leastCash.paid && total > leastCash.total)) {
      leastCash = { owners: [...owners], total, cash, paid };
    }
  }

  /** Gives item `item` to each heir in turn, then does the same for the next item. */
  function giveFrom(item: number, total: bigint) {
    if (item === assets.length) return consider(total);
    for (let heir = 0; heir < heirs.length; heir++) {
      const value = values[heir][item];
      owners[item] = heir;
      received[heir] += value;
      giveFrom(item + 1, total + value);
      received[heir] -= value;
    }
  }
  giveFrom(0, ZERO);

  function toDivision(type: ProposalType, best: Candidate | undefined): Division {
    // Cannot happen: giving each item to whoever values it most always reaches the minimums.
    if (!best) throw new Error("No workable division");
    const cash = roundCash(best.cash, unit).map(Number);
    return {
      type,
      allocation: Object.fromEntries(assets.map((a, i) => [a.id, heirs[best.owners[i]].id])),
      cash: Object.fromEntries(heirs.map((h, i) => [h.id, cash[i]])),
      totalCash: cash.reduce((sum, amount) => sum + Math.max(amount, 0), 0),
    };
  }

  return {
    result: {
      highestValue: toDivision("highest_value", highestValue),
      leastCash: toDivision("least_cash", leastCash),
    },
    combinations,
    workable,
  };
}
