import type { Metadata } from "next";
import { Noto_Sans, Noto_Sans_Bengali } from "next/font/google";
import "./globals.css";

// Noto Sans Bengali has no English letters, so both fonts are needed.
const bengali = Noto_Sans_Bengali({ subsets: ["bengali"], variable: "--font-bengali" });
const latin = Noto_Sans({ subsets: ["latin"], variable: "--font-latin" });

export const metadata: Metadata = {
  title: "ভাগ-বাটোয়ারা",
  description: "উত্তরাধিকারের সম্পত্তি ভাগে পরিবারকে একমত হতে সাহায্য করে।",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="bn" className={`${bengali.variable} ${latin.variable}`}>
      <body>{children}</body>
    </html>
  );
}
