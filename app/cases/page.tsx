import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { CaseStatus } from "@/lib/contracts";
import { createClient } from "@/lib/supabase/server";
import { SignOut } from "./sign-out";

export const metadata: Metadata = { title: "আমার কেস | ভাগ-বাটোয়ারা" };

const STATUS: Record<CaseStatus, string> = {
  draft: "প্রস্তুতি চলছে",
  active: "ভাগের কাজ চলছে",
  agreed: "✓ সবাই একমত হয়েছেন",
  stopped: "বন্ধ করা হয়েছে",
};

export default async function CasesPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");
  // The access rules return only cases this person belongs to.
  const { data: cases, error } = await supabase
    .from("cases").select("id, title, status, mediator_id").order("title");
  if (error) throw error;

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <h1 className="text-2xl font-bold">আমার কেস</h1>
      {cases.length === 0 ? (
        <p className="mt-4 rounded-lg bg-stone-100 p-4">
          এখনো কোনো কেস নেই। আপনি উত্তরাধিকারী হলে মধ্যস্থতাকারীর পাঠানো লিংকটি খুলুন।
          আপনি মধ্যস্থতাকারী হলে নতুন কেস শুরু করুন।
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {cases.map((c) => (
            <li key={c.id}>
              <Link href={`/cases/${c.id}`} className="block rounded-lg border border-stone-300 p-4">
                <span className="block text-lg font-semibold break-words text-emerald-800 underline">{c.title}</span>
                <span className="block">{STATUS[c.status]}</span>
                <span className="block text-stone-600">
                  আপনি {c.mediator_id === auth.claims.sub ? "মধ্যস্থতাকারী" : "উত্তরাধিকারী"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/cases/new"
        className="mt-6 flex min-h-12 items-center justify-center rounded-lg bg-emerald-700 px-4 font-semibold text-white">
        নতুন কেস শুরু করুন
      </Link>
      <SignOut />
    </main>
  );
}
