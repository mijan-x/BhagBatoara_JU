import type { Metadata } from "next";
import Link from "next/link";
import { NewCaseForm } from "./new-case-form";

export const metadata: Metadata = { title: "নতুন কেস | ভাগ-বাটোয়ারা" };

export default function NewCasePage() {
  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <Link href="/cases" className="inline-flex min-h-11 items-center text-emerald-800 underline">
        আমার কেসে ফিরে যান
      </Link>
      <h1 className="mt-2 text-2xl font-bold">নতুন কেস</h1>
      <NewCaseForm />
    </main>
  );
}
