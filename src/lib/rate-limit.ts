/**
 * Fixed-window rate limiter.
 *
 * - Default: in-memory (correct for a single Node process: VPS, Docker, cPanel).
 * - Serverless / several replicas (Vercel, load balancer): set
 *   UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (or Vercel's KV_REST_API_URL
 *   + KV_REST_API_TOKEN) to share counters through Upstash Redis' REST API.
 *   If Redis is unreachable the limiter falls back to memory for that call.
 */
type Result = { ok: boolean; remaining: number; retryAfter: number };
type Bucket = { count: number; reset: number };

const g = globalThis as unknown as { __rl?: Map<string, Bucket>; __rlWarned?: boolean };
const store = (g.__rl ??= new Map<string, Bucket>());

function memory(key: string, limit: number, windowMs: number): Result {
  const now = Date.now();
  const b = store.get(key);
  if (!b || b.reset < now) {
    store.set(key, { count: 1, reset: now + windowMs });
    if (store.size > 10000) for (const [k, v] of store) if (v.reset < now) store.delete(k);
    return { ok: true, remaining: limit - 1, retryAfter: 0 };
  }
  b.count++;
  return { ok: b.count <= limit, remaining: Math.max(0, limit - b.count), retryAfter: Math.ceil((b.reset - now) / 1000) };
}

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ""), token } : null;
}

export const rateLimitBackend = () => (redisConfig() ? "redis" : "memory");

async function redis(cfg: { url: string; token: string }, key: string, limit: number, windowMs: number): Promise<Result> {
  const k = `cms:rl:${key}`;
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify([["INCR", k], ["PEXPIRE", k, String(windowMs), "NX"], ["PTTL", k]]),
    cache: "no-store",
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const [incr, , ttl] = (await res.json()) as { result?: number; error?: string }[];
  if (incr?.error || typeof incr?.result !== "number") throw new Error(incr?.error ?? "bad Upstash reply");
  const count = incr.result;
  const ms = typeof ttl?.result === "number" && ttl.result > 0 ? ttl.result : windowMs;
  return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfter: count <= limit ? 0 : Math.ceil(ms / 1000) };
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<Result> {
  const cfg = redisConfig();
  if (!cfg) return memory(key, limit, windowMs);
  try {
    return await redis(cfg, key, limit, windowMs);
  } catch (e) {
    if (!g.__rlWarned) {
      g.__rlWarned = true;
      console.warn("[cms] rate limit: Redis tidak bisa dihubungi, memakai memori.", e instanceof Error ? e.message : e);
    }
    return memory(key, limit, windowMs);
  }
}
