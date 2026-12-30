import { createHmac } from "node:crypto";
import type { SolveInput } from "@/lib/contracts";

/**
 * A fingerprint of everything the solver was given. It needs the secret,
 * because someone could guess prices until a plain hash matched.
 */
export function hashInput({ heirs, assets, values }: SolveInput, secret: string) {
  const inOrder = [
    heirs.map((h) => [h.id, h.shareNum, h.shareDen]),
    assets.map((a) => a.id),
    heirs.map((h) => assets.map((a) => values[h.id][a.id])),
  ];
  return createHmac("sha256", secret).update(JSON.stringify(inOrder)).digest("hex");
}
