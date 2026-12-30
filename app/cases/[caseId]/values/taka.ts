import { formatNumber, readNumber } from "@/lib/shares/format";

/** The same limit as the database: one lakh crore taka. */
export const MAX_TAKA = 1_000_000_000_000;

/** Reads whole taka typed with Bangla or English digits and commas, or gives null. */
export function readTaka(text: string) {
  const amount = readNumber(text.replace(/[,\s]/g, ""));
  return amount !== null && amount <= MAX_TAKA ? amount : null;
}

/** 1539375 becomes "১৫ লাখ ৩৯ হাজার ৩৭৫ টাকা", so a missing zero is easy to notice. */
export function takaInWords(amount: number) {
  if (amount === 0) return "শূন্য টাকা";
  const parts: string[] = [];
  const crore = Math.floor(amount / 10_000_000);
  const lakh = Math.floor((amount % 10_000_000) / 100_000);
  const thousand = Math.floor((amount % 100_000) / 1000);
  const rest = amount % 1000;
  if (crore) parts.push(`${formatNumber(crore)} কোটি`);
  if (lakh) parts.push(`${formatNumber(lakh)} লাখ`);
  if (thousand) parts.push(`${formatNumber(thousand)} হাজার`);
  if (rest) parts.push(formatNumber(rest));
  return `${parts.join(" ")} টাকা`;
}
