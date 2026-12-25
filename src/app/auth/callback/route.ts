import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_NEXT_COOKIE, safeNext } from "@/lib/safe-next";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const cookieStore = await cookies();
  const next = safeNext(url.searchParams.get("next") ?? cookieStore.get(AUTH_NEXT_COOKIE)?.value);
  cookieStore.delete({ name: AUTH_NEXT_COOKIE, path: "/auth" });

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }

  // Keep `next` so another attempt still returns to the right page.
  const retry = new URL("/auth?error=oauth_failed", url.origin);
  retry.searchParams.set("next", next);
  return NextResponse.redirect(retry);
}
