const ZERO = BigInt(0);
const ONE = BigInt(1);

/** `BigInt` division cuts toward zero, so -21 / 2 gives -10. This gives -11. */
function floorDivide(amount: bigint, unit: bigint) {
  const cut = amount / unit;
  return amount % unit < ZERO ? cut - ONE : cut;
}

/**
 * Turns exact cash (in parts of a taka, `unit` parts to one taka) into whole
 * taka that still add up to 0. Everyone is rounded down, then the leftover taka
 * go one each to heirs in position order. An amount that was already whole is
 * skipped, so nobody moves by a full taka.
 */
export function roundCash(exact: bigint[], unit: bigint): bigint[] {
  const cash = exact.map((amount) => floorDivide(amount, unit));
  let leftover = -cash.reduce((sum, amount) => sum + amount, ZERO);
  return cash.map((amount, i) => {
    if (leftover === ZERO || exact[i] % unit === ZERO) return amount;
    leftover -= ONE;
    return amount + ONE;
  });
}
