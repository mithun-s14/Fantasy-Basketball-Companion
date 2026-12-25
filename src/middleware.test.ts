// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

type Cookie = { name: string; value: string; options: object };
const { auth } = vi.hoisted(() => ({
  auth: { user: null as { id: string } | null, refreshed: [] as Cookie[] },
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, { cookies }: { cookies: { setAll: (c: Cookie[]) => void } }) => ({
    auth: {
      getUser: async () => {
        if (auth.refreshed.length) cookies.setAll(auth.refreshed);
        return { data: { user: auth.user } };
      },
    },
  }),
}));

import { config, middleware } from "./middleware";

const visit = (path: string) => middleware(new NextRequest(`http://localhost:3000${path}`));
const location = async (path: string) => (await visit(path)).headers.get("location");

beforeEach(() => {
  auth.user = null;
  auth.refreshed = [];
});

describe("signed out", () => {
  it.each(["/roster", "/matchup?opponent=1&x=2", "/draft/abc"])("%s redirects to /auth and remembers the page", async (path) => {
    expect(await location(path)).toBe(`http://localhost:3000/auth?next=${encodeURIComponent(path)}`);
  });

  it.each(["/", "/draft", "/analyzer", "/auth", "/nfl/kickers"])("%s stays public", async (path) => {
    expect(await location(path)).toBeNull();
  });
});

describe("signed in", () => {
  beforeEach(() => {
    auth.user = { id: "u1" };
  });

  it.each(["/roster", "/matchup", "/draft/abc"])("%s opens", async (path) => {
    expect(await location(path)).toBeNull();
  });

  it.each([
    ["/auth", "/roster"],
    ["/auth?next=/matchup", "/matchup"],
    ["/auth?next=//evil.com", "/roster"],
    ["/auth?next=/auth", "/roster"], // would loop
  ])("%s goes to %s", async (path, expected) => {
    expect(await location(path)).toBe(`http://localhost:3000${expected}`);
  });

  it("passes refreshed session cookies to the browser", async () => {
    auth.refreshed = [{ name: "sb-token", value: "new", options: { httpOnly: true, path: "/" } }];
    const res = await visit("/roster");
    expect(res.cookies.get("sb-token")).toMatchObject({ value: "new", httpOnly: true });
  });
});

describe("matcher", () => {
  const runs = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

  it.each(["/roster", "/matchup", "/draft/abc", "/auth"])("covers %s", (url) => expect(runs(url)).toBe(true));
  it.each(["/_next/static/a.js", "/favicon.ico", "/fbclogo.png"])("skips %s", (url) => expect(runs(url)).toBe(false));
});
