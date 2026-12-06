import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("rate limiter when Redis is down", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("resolves as a timeout within ~300ms when Redis hangs", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    const { mcpRateLimiter } = await import("./rate-limiter");

    const start = Date.now();
    const result = await mcpRateLimiter.limit("1.2.3.4");

    expect(result.reason).toBe("timeout");
    expect(Date.now() - start).toBeLessThan(400);
  });

  it("throws after one attempt when Redis errors", async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) =>
        Promise.reject(new Error("network down")),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { mcpRateLimiter } = await import("./rate-limiter");

    await expect(mcpRateLimiter.limit("1.2.3.4")).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});