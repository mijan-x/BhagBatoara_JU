import type { AssetType } from "@/lib/contracts";

export const TYPE_NAME: Record<AssetType, string> = {
  homestead: "বসতভিটা",
  plot: "প্লট বা খালি জমি",
  agricultural: "কৃষিজমি",
  pond: "পুকুর",
  flat: "ফ্ল্যাট",
  shop: "দোকান",
  other: "অন্য কিছু",
};

const area = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 4 });
export const formatArea = (decimals: number) => `${area.format(decimals)} শতাংশ`;

const plain = new Intl.NumberFormat("bn-BD", { useGrouping: false, maximumFractionDigits: 4 });
/** For putting a saved area back into the text box. */
export const areaText = (decimals: number | null) => (decimals === null ? "" : plain.format(decimals));

/** Reads an area typed with Bangla or English digits, such as ৮.৫, or gives null. */
export function readArea(text: string) {
  const digits = text.trim().replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - "০".charCodeAt(0)));
  const area = /^\d{1,8}(\.\d{1,4})?$/.test(digits) ? Number(digits) : 0;
  return area > 0 ? area : null;
}
