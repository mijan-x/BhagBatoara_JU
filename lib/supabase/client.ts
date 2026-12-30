import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { getPublicEnv } from "./env";

/** For Client Components. It can only read what the access rules allow. */
export function createClient() {
  const { url, publishableKey } = getPublicEnv();
  return createBrowserClient<Database>(url, publishableKey);
}
