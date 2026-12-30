/** An exact share, such as 7/40. */
export type Fraction = { num: number; den: number };

const ZERO = BigInt(0);
const DATABASE_INTEGER_MAX = 2_147_483_647;

function gcd(a: bigint, b: bigint): bigint {
  return b === ZERO ? a : gcd(b, a % b);
}

/** The smallest number that every denominator divides. */
export function commonDenominator(shares: Fraction[]) {
  return shares.reduce((all, { den }) => {
    const next = BigInt(den);
    return (all / gcd(all, next)) * next;
  }, BigInt(1));
}

export function simplify({ num, den }: Fraction): Fraction {
  const divisor = Number(gcd(BigInt(num), BigInt(den)));
  return { num: num / divisor, den: den / divisor };
}

const isPositiveInteger = (n: number) =>
  Number.isInteger(n) && n > 0 && n <= DATABASE_INTEGER_MAX;

/** True only for positive fractions that make exactly one whole. */
export function sharesAddUpToOne(shares: Fraction[]) {
  if (!shares.every(({ num, den }) => isPositiveInteger(num) && isPositiveInteger(den))) {
    return false;
  }
  const whole = commonDenominator(shares);
  const sum = shares.reduce((all, { num, den }) => all + BigInt(num) * (whole / BigInt(den)), ZERO);
  return sum === whole;
}
