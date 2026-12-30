import type { SolveInput, SolveResult } from "@/lib/contracts";
import { searchDivisions } from "./search";

export { SolverInputError, type SolverInputProblem } from "./check-input";

/**
 * Finds the two fair divisions to show the family. The same input always gives
 * the same answer. Throws `SolverInputError` when the input is not complete.
 */
export function solve(input: SolveInput): SolveResult {
  return searchDivisions(input).result;
}
