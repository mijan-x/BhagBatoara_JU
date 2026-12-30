"use client";

export default function CaseError() {
  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <h1 className="text-2xl font-bold">পেজটি খোলা যাচ্ছে না</h1>
      <p role="alert" className="mt-2">সংযোগে সমস্যা হতে পারে। আপনার সেভ করা তথ্য ঠিক আছে।</p>
      <button type="button" onClick={() => window.location.reload()}
        className="mt-4 min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white">
        আবার চেষ্টা করুন
      </button>
    </main>
  );
}
