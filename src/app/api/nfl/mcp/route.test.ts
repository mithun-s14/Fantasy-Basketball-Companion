// @vitest-environment node
import { expect, it, vi } from "vitest";

const { limit } = vi.hoisted(() => ({ limit: vi.fn() }));
vi.mock("@/lib/rate-limiter", () => ({ mcpRateLimiter: { limit } }));

import { POST } from "./route";

const listTools = () =>
  POST(
    new Request("http://localhost/api/nfl/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "x-forwarded-for": "1.2.3.4, 10.0.0.1" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }),
  );

it("lists its tools, limiting by the client's own address", async () => {
  limit.mockResolvedValue({ success: true });
  const res = await listTools();
  expect(res.status).toBe(200);
  const names = (await res.json()).result.tools.map((t: { name: string }) => t.name);
  expect(names).toContain("get_dst_stats");
  expect(limit).toHaveBeenCalledWith("1.2.3.4");
});

it("answers 429 over the limit", async () => {
  limit.mockResolvedValue({ success: false });
  expect((await listTools()).status).toBe(429);
});

it("fails closed when the limiter errors or times out", async () => {
  limit.mockRejectedValueOnce(new Error("redis down"));
  expect((await listTools()).status).toBe(503);
  limit.mockResolvedValueOnce({ success: true, reason: "timeout" });
  expect((await listTools()).status).toBe(503);
});
