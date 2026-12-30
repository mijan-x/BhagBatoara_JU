import type { Metadata } from "next";
import Link from "next/link";
import { ASSET_COLUMNS, toAsset } from "@/app/api/assets/asset";
import { MAX_ASSETS } from "@/lib/contracts";
import { loadCaseView } from "@/lib/shares/case-view";
import { formatNumber } from "@/lib/shares/format";
import { AssetForm } from "./asset-form";
import { AssetItem } from "./asset-item";
import { PhotoReader } from "./photo-reader";

export const metadata: Metadata = { title: "সম্পত্তি | ভাগ-বাটোয়ারা" };

export default async function AssetsPage({ params }: PageProps<"/cases/[caseId]/assets">) {
  const { caseId } = await params;
  const { supabase, case: family } = await loadCaseView(caseId);
  const { data, error } = await supabase
    .from("assets").select(ASSET_COLUMNS).eq("case_id", family.id).order("position");
  if (error) throw error;
  const assets = data.map(toAsset);
  // Private photos open only through a link that stops working after an hour.
  const paths = [...new Set(assets.flatMap((a) => a.photoPath ?? []))];
  const signed = paths.length > 0
    ? (await supabase.storage.from("documents").createSignedUrls(paths, 3600)).data ?? [] : [];
  const photoUrl = (path: string | null) => signed.find((s) => path && s.path === path)?.signedUrl || undefined;
  const waiting = assets.filter((a) => !a.confirmed).length;
  const canChange = family.status === "draft";

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <Link href={`/cases/${caseId}`} className="inline-flex min-h-11 items-center text-emerald-800 underline">
        কেসে ফিরে যান
      </Link>
      <h1 className="mt-2 text-2xl font-bold">সম্পত্তি</h1>
      <p className="mt-1 text-stone-600">{family.title}</p>

      <p className="mt-4 rounded-lg bg-stone-100 p-4">
        {family.status === "stopped"
          ? "কেসটি বন্ধ করা হয়েছে, তাই সম্পত্তি বদলানো যাবে না।"
          : !canChange
            ? "ভাগের কাজ শুরু হয়ে গেছে, তাই সম্পত্তি আর বদলানো যাবে না।"
            : assets.length === 0
              ? "যেসব সম্পত্তি ভাগ হবে, একটি একটি করে যোগ করুন।"
              : waiting > 0
                ? `আর ${formatNumber(waiting)}টি সম্পত্তির তথ্য দেখে নিশ্চিত করতে হবে।`
                : "সব সম্পত্তি নিশ্চিত করা হয়েছে।"}
      </p>

      {assets.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xl font-bold">
            তালিকা ({formatNumber(MAX_ASSETS)}টির মধ্যে {formatNumber(assets.length)}টি)
          </h2>
          <ul className="mt-3 space-y-3">
            {assets.map((asset) => (
              <AssetItem key={asset.id} caseId={caseId} asset={asset} photoUrl={photoUrl(asset.photoPath)} canChange={canChange} />
            ))}
          </ul>
        </section>
      )}

      {canChange && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">নতুন সম্পত্তি</h2>
          {assets.length < MAX_ASSETS
            ? (
              <>
                <AssetForm caseId={caseId} />
                <details className="mt-6 rounded-lg border border-stone-300 p-4">
                  <summary className="min-h-11 cursor-pointer font-semibold">কাগজের ছবি থেকে যোগ করুন</summary>
                  <PhotoReader caseId={caseId} />
                </details>
              </>
            )
            : <p className="mt-2">একটি কেসে সর্বোচ্চ {formatNumber(MAX_ASSETS)}টি সম্পত্তি রাখা যায়।</p>}
        </section>
      )}

      <p className="mt-8 text-sm text-stone-600">
        শুধু বানানো তথ্য লিখুন। এই অ্যাপ সম্পত্তির মালিকানা যাচাই করে না।
      </p>
    </main>
  );
}
