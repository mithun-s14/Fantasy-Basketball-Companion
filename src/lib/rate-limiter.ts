import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

/**
 * Redis-backed sliding window rate limiter.
 *
 * How it works (@upstash/ratelimit's sliding window counter, not a log of
 * request timestamps):
 *   Each IP gets two counters in Redis: one for the current fixed 60s window
 *   and one for the previous window. On each request, one Lua script
 *   (atomic) does:
 *     1. estimate = floor(previous * share of previous window still inside
 *        the last 60s) + current
 *     2. If estimate >= limit, reject without counting the request
 *     3. Otherwise increment the current counter and allow
 *   It's an approximation: the previous window's requests are assumed to be
 *   spread evenly, so a burst can let through slightly more than the limit
 *   in a true rolling 60s.
 *
 *   If Redis doesn't answer within 300ms, limit() resolves with success: true
 *   and reason: "timeout" instead of throwing. Retries are off, so a Redis
 *   error throws immediately. Both routes treat a timeout or an error as a
 *   503 (fail closed).
 *
 * Why Redis instead of in-memory:
 *   Next.js API routes run as serverless functions. Multiple instances can
 *   run simultaneously, each with their own memory — so an in-memory Map
 *   would give each instance its own separate limit, making the limit
 *   ineffective. Redis is a shared external store that all instances read
 *   from, so the limit is enforced globally.
 *
 * Why Upstash:
 *   Traditional Redis requires a persistent TCP connection, which doesn't
 *   work well in serverless environments that spin up and down per request.
 *   Upstash exposes Redis over HTTP, making it compatible with Vercel and
 *   any serverless platform.
 */

const redis = new Redis({
  // Upstash Redis REST URL and token are stored in environment variables.
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  retry: { retries: 0 }, // fail fast: a Redis error throws at once and the route returns 503
});

// One client for all limiters. It's a stateless HTTP client, so sharing it
// across concurrent requests is safe.
export const chatRateLimiter = new Ratelimit({
  redis,
  // Sliding window: allows about `limit` requests per `window`.
  // Unlike a fixed window (which resets at a hard boundary and can allow
  // a burst of 2x limit at window edges), it carries a weighted share of the
  // previous window's count into the current one.
  limiter: Ratelimit.slidingWindow(3, "60 s"),
  timeout: 300,
  prefix: "fantasy_chat", // namespaces the Redis keys for this limiter
});

// Roster screenshot scans, keyed on user id. Each one is a Gemini vision call.
export const scanRateLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, "60 s"),
  timeout: 300,
  prefix: "roster_scan",
});

// Public NFL MCP endpoint (/api/nfl/mcp). An LLM makes several tool calls per answer.
export const mcpRateLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(60, "60 s"),
  timeout: 300,
  prefix: "nfl_mcp",
});

/**
 * Usage in an API route:
 *
 *   const ip = request.headers.get("x-forwarded-for") ?? "unknown";
 *   const { success, remaining, reset } = await chatRateLimiter.limit(ip);
 *
 *   if (!success) {
 *     return new Response("Too many requests", { status: 429 });
 *   }
 */
