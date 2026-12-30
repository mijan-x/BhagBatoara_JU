"use client";

import { useId, useState, type FormEvent } from "react";
import type { Asset, AssetFields } from "@/app/api/assets/asset";
import { ASSET_TYPES, type AssetType } from "@/lib/contracts";
import { areaText, readArea, TYPE_NAME } from "./format";
import { useSave } from "./use-save";

const BOX = "mt-1 min-h-12 w-full rounded-lg border border-stone-400 bg-white px-3";

/** Adds a new item, or edits `asset` when one is given. */
export function AssetForm({ caseId, asset, draft, photoPath, onDone }: {
  caseId: string; asset?: Asset; onDone?: () => void;
  /** Read by Gemini and not saved yet. */
  draft?: AssetFields; photoPath?: string;
}) {
  const id = useId();
  const start = asset ?? draft;
  const { save, busy, error } = useSave();
  const [type, setType] = useState<AssetType | "">(start?.type ?? "");
  const [name, setName] = useState(start?.name ?? "");
  const [dagNo, setDagNo] = useState(start?.dagNo ?? "");
  const [area, setArea] = useState(areaText(start?.areaDecimal ?? null));

  const areaDecimal = readArea(area);
  const areaWrong = area.trim() !== "" && areaDecimal === null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!type || areaWrong) return;
    const fields: AssetFields = { type, name: name.trim(), dagNo: dagNo.trim() || null, areaDecimal };
    const saved = asset
      ? await save("PATCH", `/api/assets/${asset.id}`, fields)
      : await save("POST", "/api/assets", {
        caseId, ...fields, ...(photoPath && { photoPath }), ...(draft && { source: "ai_draft" }),
      });
    if (!saved) return;
    if (!start) {
      setType("");
      setName("");
      setDagNo("");
      setArea("");
    }
    onDone?.();
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-4">
      <div>
        <label htmlFor={`${id}-type`} className="font-semibold">কী ধরনের সম্পত্তি?</label>
        <select id={`${id}-type`} required value={type} className={BOX}
          onChange={(e) => setType(e.target.value as AssetType)}>
          <option value="" disabled>বেছে নিন</option>
          {ASSET_TYPES.map((t) => <option key={t} value={t}>{TYPE_NAME[t]}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-name`} className="font-semibold">নাম</label>
        <input id={`${id}-name`} required maxLength={120} autoComplete="off" value={name}
          placeholder="যেমন: রাস্তার পাশের জমি" className={BOX}
          onChange={(e) => setName(e.target.value)} />
        <p className="mt-1 text-sm text-stone-600">এমন নাম দিন, যা শুনে পরিবারের সবাই চিনবেন।</p>
      </div>
      <div>
        <label htmlFor={`${id}-dag`} className="font-semibold">দাগ নম্বর (না জানলে খালি রাখুন)</label>
        <input id={`${id}-dag`} maxLength={60} autoComplete="off" value={dagNo} className={BOX}
          onChange={(e) => setDagNo(e.target.value)} />
      </div>
      <div>
        <label htmlFor={`${id}-area`} className="font-semibold">পরিমাণ, শতাংশে (না জানলে খালি রাখুন)</label>
        <input id={`${id}-area`} inputMode="decimal" autoComplete="off" value={area}
          placeholder="যেমন: ৮.৫" className={BOX} aria-invalid={areaWrong}
          aria-describedby={areaWrong ? `${id}-area-error` : undefined}
          onChange={(e) => setArea(e.target.value)} />
        {areaWrong && (
          <p id={`${id}-area-error`} role="alert" className="mt-1 text-red-700">
            শুধু শতাংশের সংখ্যা লিখুন, যেমন ১২ বা ৮.৫। কাঠা বা বর্গফুট লিখবেন না।
          </p>
        )}
      </div>
      {asset?.confirmed && (
        <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
          তথ্য বদলালে সম্পত্তিটি আবার নিশ্চিত করতে হবে।
        </p>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-3">
        <button disabled={busy || areaWrong}
          className="min-h-12 flex-1 rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-60">
          {busy ? "সেভ হচ্ছে…" : asset ? "সেভ করুন" : "সম্পত্তি যোগ করুন"}
        </button>
        {asset && (
          <button type="button" disabled={busy} onClick={onDone}
            className="min-h-12 rounded-lg border border-stone-400 px-4">
            বাতিল
          </button>
        )}
      </div>
    </form>
  );
}
