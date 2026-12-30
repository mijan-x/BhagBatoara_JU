import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <h1 className="text-2xl font-bold">পেজটি পাওয়া যায়নি</h1>
      <p className="mt-2">লিংকটি ভুল হতে পারে, অথবা এই কেস দেখার অনুমতি আপনার নেই।</p>
      <Link href="/cases" className="mt-4 inline-flex min-h-11 items-center text-emerald-800 underline">
        আমার কেসে যান
      </Link>
    </main>
  );
}
