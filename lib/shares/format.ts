import type { Fraction } from "./fraction";

// Bangla digits, grouped by lakh and crore: ১৫,৩৯,৩৭৫
const whole = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 0 });
const plain = new Intl.NumberFormat("bn-BD", { useGrouping: false });
const percent = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 });

export const formatNumber = (n: number) => whole.format(n);
export const formatTaka = (amount: number) => `${whole.format(amount)} টাকা`;
export const formatFraction = ({ num, den }: Fraction) => `${plain.format(num)}/${plain.format(den)}`;
/** For reading only. Every calculation uses the exact fraction. */
export const formatPercent = ({ num, den }: Fraction) => `${percent.format((num / den) * 100)}%`;

/** Reads a whole number typed with Bangla or English digits, or gives null. */
export function readNumber(text: string) {
  const digits = text.trim().replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - "০".charCodeAt(0)));
  return /^\d{1,15}$/.test(digits) ? Number(digits) : null;
}
