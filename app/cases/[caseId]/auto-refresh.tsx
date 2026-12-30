"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Joining, confirming and property are not live updates, so look again now and then. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 15_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
