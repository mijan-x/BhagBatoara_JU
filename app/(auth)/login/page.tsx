import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { AcceptInvite } from "./accept-invite";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "লগইন | ভাগ-বাটোয়ারা",
  // The address can hold an invite token, so never pass it to another site.
  referrer: "no-referrer",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { invite } = await searchParams;
  const token = typeof invite === "string" && invite !== "" ? invite : null;

  let email: string | null = null;
  if (isSupabaseConfigured) {
    const { data } = await (await createClient()).auth.getClaims();
    if (data?.claims) {
      if (!token) redirect("/cases");
      email = data.claims.email ?? "";
    }
  }

  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <h1 className="text-3xl font-bold">ভাগ-বাটোয়ারা</h1>
      <p className="mt-2">
        {token
          ? "আপনাকে পরিবারের সম্পত্তি ভাগের কাজে যোগ দিতে ডাকা হয়েছে।"
          : "সম্পত্তি কে কোনটি নেবেন, তা নিয়ে পরিবারকে একমত হতে সাহায্য করে।"}
      </p>
      <ul className="mt-4 list-disc space-y-1 rounded-lg bg-stone-100 p-4 pl-8">
        <li>আপনার দেওয়া দাম পরিবারের কেউ বা মধ্যস্থতাকারী দেখতে পান না।</li>
        <li>সবাই রাজি না হলে কোনো ভাগ চূড়ান্ত হয় না।</li>
        <li>এই অ্যাপ আইনি বা ধর্মীয় সিদ্ধান্ত দেয় না।</li>
      </ul>
      {!isSupabaseConfigured ? (
        <p role="alert" className="mt-6 rounded-lg bg-amber-50 p-4 text-amber-950">
          লগইন এখনো চালু হয়নি। একটু পরে আবার আসুন।
        </p>
      ) : token && email !== null ? (
        <AcceptInvite token={token} email={email} />
      ) : (
        <LoginForm token={token} />
      )}
    </main>
  );
}
