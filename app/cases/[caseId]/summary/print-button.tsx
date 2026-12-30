"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()}
      className="mt-4 min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white print:hidden">
      প্রিন্ট করুন বা PDF রাখুন
    </button>
  );
}
