"use client";

import { useEffect, useId, useState } from "react";
import type { AssetFields } from "@/app/api/assets/asset";
import { createClient } from "@/lib/supabase/client";
import { AssetForm } from "./asset-form";
import { shrinkPhoto } from "./shrink-photo";

type Draft = AssetFields & { key: string };

/** Uploads a photo of a sample paper, then lets a person or Gemini fill in the items. */
export function PhotoReader({ caseId }: { caseId: string }) {
  const id = useId();
  const [isSample, setIsSample] = useState(false);
  const [photo, setPhoto] = useState<{ path: string; url: string } | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [busy, setBusy] = useState<"upload" | "read" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  async function upload(file: File) {
    setBusy("upload");
    setMessage(null);
    try {
      const small = await shrinkPhoto(file);
      const path = `${caseId}/${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")}.jpg`;
      const { error } = await createClient().storage
        .from("documents").upload(path, small, { contentType: "image/jpeg" });
      if (error) throw error;
      setPhoto({ path, url: URL.createObjectURL(small) });
      setDrafts(null);
    } catch {
      setMessage("ছবিটি যোগ করা গেল না। অন্য ছবি দিন, অথবা ছবি ছাড়াই নিচে লিখুন।");
    }
    setBusy(null);
  }

  async function read() {
    setBusy("read");
    setMessage(null);
    try {
      const response = await fetch("/api/assets/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId, photoPath: photo!.path }),
      });
      const answer = await response.json();
      if (!response.ok) setMessage(answer.error.message);
      else if (answer.draft.items.length === 0) setMessage("ছবিতে কোনো সম্পত্তির তথ্য পাওয়া যায়নি। নিজে লিখুন।");
      else setDrafts(answer.draft.items.map((item: AssetFields, i: number) => ({ ...item, key: `${photo!.path}-${i}` })));
    } catch {
      setMessage("সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন, অথবা নিজে লিখুন।");
    }
    setBusy(null);
  }

  return (
    <div className="mt-3">
      {!photo && (
        <>
          <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
            আসল দলিল বা খতিয়ানের ছবি দেবেন না। ছবিটি পড়ার জন্য গুগলের এআই-এ পাঠানো হতে পারে।
          </p>
          <label className="mt-2 flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5" checked={isSample} onChange={(e) => setIsSample(e.target.checked)} />
            এটি বানানো নমুনা কাগজ, আসল নয়
          </label>
          <label htmlFor={`${id}-photo`} className="mt-2 block font-semibold">কাগজের ছবি</label>
          <input id={`${id}-photo`} type="file" accept="image/jpeg,image/png,image/webp"
            disabled={!isSample || busy !== null}
            className="mt-1 min-h-12 w-full rounded-lg border border-stone-400 p-2 disabled:opacity-60"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }} />
          {busy === "upload" && <p role="status" className="mt-2">ছবি যোগ হচ্ছে…</p>}
        </>
      )}
      {photo && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of a private photo */}
          <img src={photo.url} alt="যোগ করা কাগজের ছবি" className="max-h-96 w-full rounded-lg border border-stone-300 object-contain" />
          {!drafts && (
            <button type="button" disabled={busy !== null} onClick={read}
              className="mt-3 min-h-12 w-full rounded-lg border border-emerald-700 px-4 font-semibold text-emerald-800 disabled:opacity-60">
              {busy === "read" ? "ছবি পড়া হচ্ছে…" : "এআই দিয়ে ছবি পড়ুন"}
            </button>
          )}
          {drafts && drafts.length > 0 && (
            <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-amber-950">
              এআই ভুল পড়তে পারে। প্রতিটি তথ্য ছবির সঙ্গে মিলিয়ে নিন। যোগ না করা পর্যন্ত কিছুই সেভ হয় না।
            </p>
          )}
          {drafts?.map((draft) => (
            <div key={draft.key} className="mt-4 rounded-lg border-2 border-amber-600 p-4">
              <h3 className="font-semibold break-words">এআই-এর খসড়া: {draft.name}</h3>
              <AssetForm caseId={caseId} draft={draft} photoPath={photo.path}
                onDone={() => setDrafts((now) => now!.filter(({ key }) => key !== draft.key))} />
              <button type="button" className="mt-2 min-h-11 text-red-700 underline"
                onClick={() => setDrafts((now) => now!.filter(({ key }) => key !== draft.key))}>
                এই খসড়া বাদ দিন
              </button>
            </div>
          ))}
          {!drafts && (
            <div className="mt-4">
              <h3 className="font-semibold">অথবা ছবি দেখে নিজে লিখুন</h3>
              <AssetForm caseId={caseId} photoPath={photo.path} />
            </div>
          )}
          <button type="button" className="mt-3 min-h-11 underline"
            onClick={() => { setPhoto(null); setDrafts(null); setMessage(null); }}>
            {drafts?.length === 0 ? "শেষ হয়েছে" : "অন্য ছবি দিন"}
          </button>
        </>
      )}
      {message && <p role="alert" className="mt-2 text-red-700">{message}</p>}
    </div>
  );
}
