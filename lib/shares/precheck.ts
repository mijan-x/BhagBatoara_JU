/** The mediator's answers before any share is set. */
export type Precheck = {
  debtsSettled: boolean;
  funeralCostsSettled: boolean;
  willSettled: boolean; // also true when there is no will
  minorHeir: boolean;
  ownershipDisputed: boolean;
};

export type PrecheckResult = {
  /** `wait`: settle the reasons first. `stop`: set the case to `stopped` and advise a lawyer. */
  result: "continue" | "wait" | "stop";
  reasons: (keyof Precheck)[];
};

const MUST_NOT_BE = ["minorHeir", "ownershipDisputed"] as const;
const MUST_BE = ["debtsSettled", "funeralCostsSettled", "willSettled"] as const;

export function checkPrecheck(answers: Precheck): PrecheckResult {
  const stop = MUST_NOT_BE.filter((key) => answers[key]);
  if (stop.length > 0) return { result: "stop", reasons: stop };
  const wait = MUST_BE.filter((key) => !answers[key]);
  if (wait.length > 0) return { result: "wait", reasons: wait };
  return { result: "continue", reasons: [] };
}
