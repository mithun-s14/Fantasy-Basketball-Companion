const HOME = "/roster";

/** Holds `next` while the user is away at Google. */
export const AUTH_NEXT_COOKIE = "auth_next";

/** Where to send someone after signing in: a path on this site, or /roster. Never another site, never back to /auth. */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !URL.canParse(next, "http://local")) return HOME;
  const { origin, pathname, search, hash } = new URL(next, "http://local");
  // A path of "//evil.com" (from "/.//evil.com") would leave the site when followed.
  if (!next || origin !== "http://local" || pathname.startsWith("//") || /^\/auth(\/|$)/.test(pathname)) return HOME;
  return pathname + search + hash;
}
