import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv, isSupabaseConfigured } from "./env";

/** Keeps the login fresh and sends signed-out visitors from /cases to /login. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  // Lets teammates work on pages with sample data before they have the keys.
  if (!isSupabaseConfigured) return response;

  const { url, publishableKey } = getPublicEnv();
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // Keep this directly after creating the client, or users get logged out at random.
  const { data } = await supabase.auth.getClaims();

  const { pathname } = request.nextUrl;
  const isCasePage = pathname === "/cases" || pathname.startsWith("/cases/");
  if (!data?.claims && isCasePage) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }
  return response;
}
