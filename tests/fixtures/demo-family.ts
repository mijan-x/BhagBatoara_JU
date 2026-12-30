import type { Relation, SolveInput, SolveResult } from "@/lib/contracts";

/** The made-up demo family, with its expected results. Not a real family. */

const LAKH = 100_000;
const ASSET_IDS = ["homestead", "road_plot", "pond", "paddy_a", "paddy_b", "shop"];

const lakh = (...amounts: number[]) =>
  Object.fromEntries(ASSET_IDS.map((id, i) => [id, amounts[i] * LAKH]));

export const demoRelations: Relation[] = ["wife", "son", "son", "daughter"];

export const demoInput: SolveInput = {
  heirs: [
    { id: "widow", shareNum: 1, shareDen: 8 },
    { id: "son_1", shareNum: 7, shareDen: 20 },
    { id: "son_2", shareNum: 7, shareDen: 20 },
    { id: "daughter", shareNum: 7, shareDen: 40 },
  ],
  assets: ASSET_IDS.map((id) => ({ id })),
  values: {
    widow: lakh(36, 28, 10, 14, 12, 20),
    son_1: lakh(30, 46, 8, 16, 14, 26),
    son_2: lakh(26, 34, 12, 24, 22, 24),
    daughter: lakh(24, 30, 20, 14, 12, 34),
  },
};

export const demoExpected: SolveResult = {
  highestValue: {
    type: "highest_value",
    allocation: {
      homestead: "widow",
      road_plot: "son_1",
      pond: "daughter",
      paddy_a: "son_2",
      paddy_b: "son_2",
      shop: "daughter",
    },
    cash: { widow: -1_539_375, son_1: 1_869_750, son_2: 1_939_750, daughter: -2_270_125 },
    totalCash: 3_809_500,
  },
  leastCash: {
    type: "least_cash",
    allocation: {
      homestead: "daughter",
      road_plot: "son_1",
      pond: "son_1",
      paddy_a: "widow",
      paddy_b: "son_2",
      shop: "son_2",
    },
    cash: { widow: 110_625, son_1: -470_250, son_2: 399_750, daughter: -40_125 },
    totalCash: 510_375,
  },
};
