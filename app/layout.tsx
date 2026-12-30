import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ভাগ-বাটোয়ারা",
  description: "উত্তরাধিকারের সম্পত্তি ভাগে পরিবারকে একমত হতে সাহায্য করে।",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}
