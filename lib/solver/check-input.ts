import { MAX_ASSETS, MAX_HEIRS, type SolveInput } from "@/lib/contracts";
import { sharesAddUpToOne } from "@/lib/shares/fraction";

/** The same limit as the database. It keeps every total exact as a normal number. */
const MAX_AMOUNT = 1_000_000_000_000;

export type SolverInputProblem =
  | "bad_heirs" | "bad_assets" | "bad_shares" | "missing_value" | "bad_value";

/** Holds only a code. Values are private, so the message must never contain one. */
export class SolverInputError extends Error {
  constructor(readonly code: SolverInputProblem) {
    super(code);
    this.name = "SolverInputError";
  }
}

const isGoodList = (list: { id: string }[], max: number) =>
  list.length >= 1 && list.length <= max && new Set(list.map(({ id }) => id)).size === list.length;

export function checkInput({ heirs, assets, values }: SolveInput) {
  if (!isGoodList(heirs, MAX_HEIRS)) throw new SolverInputError("bad_heirs");
  if (!isGoodList(assets, MAX_ASSETS)) throw new SolverInputError("bad_assets");
  if (!sharesAddUpToOne(heirs.map((h) => ({ num: h.shareNum, den: h.shareDen })))) {
    throw new SolverInputError("bad_shares");
  }
  for (const heir of heirs) {
    for (const asset of assets) {
      const amount: number | undefined = values[heir.id]?.[asset.id];
      if (amount === undefined || amount === null) throw new SolverInputError("missing_value");
      if (!Number.isInteger(amount) || amount < 0 || amount > MAX_AMOUNT) {
        throw new SolverInputError("bad_value");
      }
    }
  }
}
