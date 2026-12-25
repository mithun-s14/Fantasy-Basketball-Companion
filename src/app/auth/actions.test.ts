import { describe, it, expect, vi, beforeEach } from "vitest";

// Must hoist mocks before imports
const { mockSignInWithOAuth, mockSignOut, mockSignInWithPassword, mockSignUp } = vi.hoisted(() => ({
  mockSignInWithOAuth: vi.fn(),
  mockSignOut: vi.fn(),
  mockSignInWithPassword: vi.fn(),
  mockSignUp: vi.fn(),
}));

const mockRedirect = vi.hoisted(() => vi.fn((url: string): never => {
  throw Object.assign(new Error(`NEXT_REDIRECT:${url}`), { digest: `NEXT_REDIRECT:${url}` });
}));

vi.mock("next/navigation", () => ({ redirect: mockRedirect }));

const mockSetCookie = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: mockSetCookie }),
  headers: vi.fn(async () => ({
    get: (key: string) => {
      if (key === "x-forwarded-host") return null;
      if (key === "host") return "localhost:3000";
      if (key === "x-forwarded-proto") return "http";
      return null;
    },
  })),
}));

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      signInWithOAuth: mockSignInWithOAuth,
      signOut: mockSignOut,
    },
  })),
}));

import { login, logout, signInWithGoogle, signup } from "@/app/auth/actions";

describe("signInWithGoogle", () => {
  const emptyFormData = new FormData();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to the OAuth URL on success", async () => {
    mockSignInWithOAuth.mockResolvedValue({
      data: { url: "https://accounts.google.com/oauth/authorize?client_id=test" },
      error: null,
    });

    await expect(signInWithGoogle(null, emptyFormData)).rejects.toThrow(
      "NEXT_REDIRECT:https://accounts.google.com/oauth/authorize?client_id=test"
    );

    expect(mockSignInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "http://localhost:3000/auth/callback" },
    });
  });

  it("returns error when supabase returns an error", async () => {
    mockSignInWithOAuth.mockResolvedValue({
      data: { url: null },
      error: new Error("OAuth error"),
    });

    const result = await signInWithGoogle(null, emptyFormData);
    expect(result).toEqual({ error: "Could not initiate Google sign-in. Please try again." });
  });

  it("returns error when no URL is returned", async () => {
    mockSignInWithOAuth.mockResolvedValue({
      data: { url: null },
      error: null,
    });

    const result = await signInWithGoogle(null, emptyFormData);
    expect(result).toEqual({ error: "Could not initiate Google sign-in. Please try again." });
  });

  it("uses NEXT_PUBLIC_SITE_URL env var when set", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://myapp.com";
    mockSignInWithOAuth.mockResolvedValue({
      data: { url: "https://accounts.google.com/oauth?x=1" },
      error: null,
    });

    await expect(signInWithGoogle(null, emptyFormData)).rejects.toThrow();

    expect(mockSignInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "https://myapp.com/auth/callback" },
    });

    delete process.env.NEXT_PUBLIC_SITE_URL;
  });
});

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

describe("login", () => {
  beforeEach(() => vi.clearAllMocks());

  it("normalizes the email, leaves the password alone, and redirects to /roster", async () => {
    mockSignInWithPassword.mockResolvedValue({ error: null });
    await expect(login(null, form({ email: " Me@Example.com ", password: " Pass 1 " }))).rejects.toThrow("NEXT_REDIRECT:/roster");
    expect(mockSignInWithPassword).toHaveBeenCalledWith({ email: "me@example.com", password: " Pass 1 " });
  });

  it("hides the reason a login failed", async () => {
    mockSignInWithPassword.mockResolvedValue({ error: new Error("User not found") });
    expect(await login(null, form({ email: "a@b.co", password: "x" }))).toEqual({ error: "Invalid email or password." });
  });

  it("rejects missing fields without calling Supabase", async () => {
    expect(await login(null, form({ email: "a@b.co" }))).toHaveProperty("error");
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  });
});

describe("signup", () => {
  beforeEach(() => vi.clearAllMocks());
  const ok = { email: "a@b.co", password: "passw0rd", confirm: "passw0rd" };

  it("creates the account and redirects to /roster", async () => {
    mockSignUp.mockResolvedValue({ error: null });
    await expect(signup(null, form(ok))).rejects.toThrow("NEXT_REDIRECT:/roster");
    expect(mockSignUp).toHaveBeenCalledWith({ email: "a@b.co", password: "passw0rd" });
  });

  it.each([
    ["a bad email", { email: "nope" }, /valid email/],
    ["a short password", { password: "a1", confirm: "a1" }, /8–72/],
    ["a password without a digit", { password: "password", confirm: "password" }, /number/],
    ["a password over bcrypt's 72 characters", { password: "a1".repeat(37), confirm: "a1".repeat(37) }, /8–72/],
    ["mismatched passwords", { confirm: "passw0rd2" }, /do not match/],
  ])("rejects %s without calling Supabase", async (_case, change, message) => {
    expect(await signup(null, form({ ...ok, ...change }))).toEqual({ error: expect.stringMatching(message) });
    expect(mockSignUp).not.toHaveBeenCalled();
  });
});

describe("returning to the page they came from", () => {
  beforeEach(() => vi.clearAllMocks());
  const fields = { email: "a@b.co", password: "passw0rd", confirm: "passw0rd" };

  it.each([
    ["/matchup?opponent=1", "/matchup?opponent=1"],
    ["https://evil.com", "/roster"],
  ])("next=%s goes to %s", async (next, expected) => {
    mockSignInWithPassword.mockResolvedValue({ error: null });
    mockSignUp.mockResolvedValue({ error: null });
    mockSignInWithOAuth.mockResolvedValue({ data: { url: "https://accounts.google.com/x" }, error: null });

    await expect(login(null, form({ ...fields, next }))).rejects.toThrow();
    await expect(signup(null, form({ ...fields, next }))).rejects.toThrow();
    expect(mockRedirect.mock.calls).toEqual([[expected], [expected]]);

    await expect(signInWithGoogle(null, form({ next }))).rejects.toThrow("accounts.google.com");
    expect(mockSetCookie).toHaveBeenCalledWith("auth_next", expected, expect.objectContaining({ httpOnly: true, path: "/auth" }));
  });
});

describe("logout", () => {
  it("signs out, then goes home", async () => {
    mockSignOut.mockResolvedValue({ error: null });
    await expect(logout()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(mockSignOut).toHaveBeenCalled();
  });
});
