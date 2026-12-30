"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function SignOut() {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} className="mt-4 min-h-11 w-full underline"
      onClick={async () => {
        setBusy(true);
        await createClient().auth.signOut({ scope: "local" });
        // A full page load, so no private page stays in memory on a shared phone.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login");
      }}>
      লগআউট করুন
    </button>
  );
}
