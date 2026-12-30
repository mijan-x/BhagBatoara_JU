"use client";

import { useState } from "react";
import type { Asset } from "@/app/api/assets/asset";
import { AssetForm } from "./asset-form";
import { formatArea, TYPE_NAME } from "./format";
import { useSave } from "./use-save";

export function AssetItem({ caseId, asset, canChange }: {
  caseId: string; asset: Asset; canChange: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { save, busy, error } = useSave();
  const { type, name, dagNo, areaDecimal } = asset;

  if (editing && canChange) {
    return (
      <li className="rounded-lg border-2 border-emerald-700 p-4">
        <h3 className="font-semibold">সম্পত্তি বদলান</h3>
        <AssetForm caseId={caseId} asset={asset} onDone={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="rounded-lg border border-stone-300 p-4">
      <h3 className="text-lg font-semibold break-words">{name}</h3>
      <p className="text-stone-600">{TYPE_NAME[type]}</p>
      <dl className="mt-2">
        <div className="flex gap-2">
          <dt>দাগ নম্বর:</dt>
          <dd className="min-w-0 break-words">{dagNo ?? "দেওয়া হয়নি"}</dd>
        </div>
        <div className="flex gap-2">
          <dt>পরিমাণ:</dt>
          <dd>{areaDecimal === null ? "দেওয়া হয়নি" : formatArea(areaDecimal)}</dd>
        </div>
      </dl>
      <p className={`mt-2 ${asset.confirmed ? "text-emerald-800" : "text-amber-800"}`}>
        {asset.confirmed ? "✓ নিশ্চিত করা হয়েছে" : "এখনো নিশ্চিত করা হয়নি"}
      </p>
      {canChange && (
        <div className="mt-3 flex gap-3">
          {!asset.confirmed && (
            <button type="button" disabled={busy}
              onClick={() => save("PATCH", `/api/assets/${asset.id}`, {
                confirmed: true, seen: { type, name, dagNo, areaDecimal },
              })}
              className="min-h-12 flex-1 rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60">
              {busy ? "পাঠানো হচ্ছে…" : "তথ্য ঠিক আছে"}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => setEditing(true)}
            aria-label={`${name}: তথ্য বদলান`}
            className="min-h-12 rounded-lg border border-stone-400 px-4">
            বদলান
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </li>
  );
}
