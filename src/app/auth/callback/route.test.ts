import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockExchangeCodeForSession } = vi.hoisted(() => ({
  mockExchangeCodeForSession: vi.fn(),
}));

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { exchangeCodeForSession: mockExchangeCodeForSession },
  })),
}));

const { cookieJar } = vi.hoisted(() => ({ cookieJar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
    delete: ({ name }: { name: string }) => cookieJar.delete(name),
  }),
}));

vi.mock("next/server", () => ({
  NextResponse: {
    redirect: (url: URL) => ({ redirectUrl: url.toString() }),
  },
}));

import { GET } from "@/app/auth/callback/route";

describe("GET /auth/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookieJar.clear();
  });

  it("redirects to /roster on successful code exchange", async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: null });
    const req = new Request("http://localhost:3000/auth/callback?code=abc123");

    const res = await GET(req) as unknown as { redirectUrl: string };
    expect(res.redirectUrl).toBe("http://localhost:3000/roster");
    expect(mockExchangeCodeForSession).toHaveBeenCalledWith("abc123");
  });

  it("redirects to the next param on success", async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: null });
    const req = new Request("http://localhost:3000/auth/callback?code=xyz&next=/matchup");

    const res = await GET(req) as unknown as { redirectUrl: string };
    expect(res.redirectUrl).toBe("http://localhost:3000/matchup");
  });

  it("returns to the page saved before leaving for Google, once", async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: null });
    cookieJar.set("auth_next", "/matchup?opponent=1");
    const go = async () => (await GET(new Request("http://localhost:3000/auth/callback?code=xyz"))) as unknown as { redirectUrl: string };

    expect((await go()).redirectUrl).toBe("http://localhost:3000/matchup?opponent=1");
    expect((await go()).redirectUrl).toBe("http://localhost:3000/roster");
  });

  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "http://"])(
    "ignores a next param that leaves the site: %s",
    async (next) => {
      mockExchangeCodeForSession.mockResolvedValue({ error: null });
      const req = new Request(`http://localhost:3000/auth/callback?code=xyz&next=${encodeURIComponent(next)}`);

      const res = await GET(req) as unknown as { redirectUrl: string };
      expect(res.redirectUrl).toBe("http://localhost:3000/roster");
    },
  );

  it("redirects to /auth?error=oauth_failed when no code is present", async () => {
    const req = new Request("http://localhost:3000/auth/callback");

    const res = await GET(req) as unknown as { redirectUrl: string };
    expect(res.redirectUrl).toBe("http://localhost:3000/auth?error=oauth_failed&next=%2Froster");
    expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("redirects to /auth?error=oauth_failed when code exchange fails", async () => {
    mockExchangeCodeForSession.mockResolvedValue({ error: new Error("invalid code") });
    const req = new Request("http://localhost:3000/auth/callback?code=bad");

    const res = await GET(req) as unknown as { redirectUrl: string };
    expect(res.redirectUrl).toBe("http://localhost:3000/auth?error=oauth_failed&next=%2Froster");
  });
});
