import type { SolveInput, SolveResult } from "@/lib/contracts";
import { demoInput } from "./demo-family";

/**
 * Round two of the made-up demo family. In round one Option A goes to the vote
 * and the daughter objects, because she would have to pay 22,70,125 in cash.
 * She then lowers two of her values: the pond from 20 to 10 lakh and the shop
 * from 34 to 28 lakh. Everyone else saves the same values again.
 */
export const roundTwoInput: SolveInput = {
  ...demoInput,
  values: {
    ...demoInput.values,
    daughter: { ...demoInput.values.daughter, pond: 1_000_000, shop: 2_800_000 },
  },
};

/** Worked out separately from lib/solver. No option is tied. */
export const roundTwoExpected: SolveResult = {
  highestValue: {
    type: "highest_value",
    allocation: {
      homestead: "widow",
      road_plot: "son_1",
      pond: "son_2",
      paddy_a: "son_2",
      paddy_b: "son_2",
      shop: "daughter",
    },
    cash: { widow: -1_679_375, son_1: 1_477_750, son_2: 347_750, daughter: -146_125 },
    totalCash: 1_825_500,
  },
  leastCash: {
    type: "least_cash",
    allocation: {
      homestead: "son_2",
      road_plot: "son_1",
      pond: "daughter",
      paddy_a: "son_2",
      paddy_b: "daughter",
      shop: "widow",
    },
    cash: { widow: -454_375, son_1: 427_750, son_2: 97_750, daughter: -71_125 },
    totalCash: 525_500,
  },
};
