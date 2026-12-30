import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { getPublicEnv } from "./env";

/**
 * For Server Components and routes. It acts as the signed-in user, so the
 * access rules apply. Use this one to read data for a page.
 */
export async function createClient() {
  // Read cookies first. It tells Next.js to run the page for each visitor, so a
  // build without Supabase keys does not try to make the page in advance.
  const cookieStore = await cookies();
  const { url, publishableKey } = getPublicEnv();
  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot set cookies. proxy.ts refreshes them.
        }
      },
    },
  });
}
