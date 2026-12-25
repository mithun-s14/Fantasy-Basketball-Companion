import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  // Only follow `next` within this site; "//evil.com" and full URLs resolve elsewhere.
  const next = url.searchParams.get("next") ?? "/roster";
  const target = URL.canParse(next, url.origin) ? new URL(next, url.origin) : null;
  const destination = target?.origin === url.origin ? target : new URL("/roster", url.origin);

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(destination);
    }
  }

  return NextResponse.redirect(new URL("/auth?error=oauth_failed", url.origin));
}
