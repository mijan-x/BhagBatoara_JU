import type { AssetId } from "@/lib/contracts";
import type { Fraction } from "./fraction";

/**
 * What one heir gets, by that heir's own values. PRIVATE: show it only to them.
 *
 * The minimum drops any part of a taka. Cash is rounded by less than one taka,
 * so the final value shown is never below the minimum shown.
 */
export function ownResult({ share, values, received, cash }: {
  share: Fraction;
  values: Record<AssetId, number>;
  received: AssetId[];
  cash: number;
}) {
  const total = Object.values(values).reduce((sum, amount) => sum + amount, 0);
  const items = received.reduce((sum, id) => sum + values[id], 0);
  const minimum = Number((BigInt(total) * BigInt(share.num)) / BigInt(share.den));
  return { total, minimum, items, cash, final: items + cash };
}
