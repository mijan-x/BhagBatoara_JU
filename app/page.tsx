import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <h1 className="text-3xl font-bold">ভাগ-বাটোয়ারা</h1>
      <p className="mt-4">
        উত্তরাধিকারের সম্পত্তি কে কোনটি নেবেন, তা নিয়ে পরিবারকে একমত হতে সাহায্য করে।
      </p>
      <p className="mt-4">
        এই অ্যাপ আইনি বা ধর্মীয় সিদ্ধান্ত দেয় না এবং নিবন্ধিত দলিলের বিকল্প নয়।
      </p>
      <Link href="/cases"
        className="mt-6 flex min-h-12 items-center justify-center rounded-lg bg-emerald-700 px-4 font-semibold text-white">
        শুরু করুন
      </Link>
    </main>
  );
}
