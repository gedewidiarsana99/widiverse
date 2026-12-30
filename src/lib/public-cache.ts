/**
 * Cross-request cache for public-site data (unstable_cache, which persists in
 * .next/cache across restarts and deployments).
 *
 * Every entry carries the PUBLIC_TAG and is emptied by `revalidate()`, which
 * every admin mutation calls in place of revalidatePath. As a safety net for
 * changes made outside the app (seed, SQL, another process), an entry also
 * expires after REVALIDATE_SECONDS; that is also how scheduled posts appear
 * even when no cron job runs.
 *
 * Keys include the build id, so a deployment never reads entries written by
 * the previous version of the code.
 *
 * unstable_cache stores JSON, so Dates are encoded on the way in and revived
 * on the way out: callers get the same types as the uncached function.
 */
import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";

export const PUBLIC_TAG = "public-content";

/**
 * Part of every key: entries survive restarts, but a new build (whose data
 * shapes may differ) starts with an empty cache.
 */
const BUILD_ID = (() => {
  try {
    return readFileSync(join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim();
  } catch {
    return "dev";
  }
})();
export const REVALIDATE_SECONDS = 300;

type Encoded = unknown;
const DATE_KEY = "__cmsDate";

function encode(v: unknown): Encoded {
  if (v instanceof Date) return { [DATE_KEY]: v.toISOString() };
  if (Array.isArray(v)) return v.map(encode);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]));
  return v;
}

function decode(v: Encoded): unknown {
  if (Array.isArray(v)) return v.map(decode);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o[DATE_KEY] === "string" && Object.keys(o).length === 1) return new Date(o[DATE_KEY] as string);
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, decode(x)]));
  }
  return v;
}

/**
 * Wraps a data function so its result is shared between requests. `key` must
 * be unique per function; the arguments are part of the cache key, so pass
 * everything the function depends on (site id, slug, page...).
 */
export function publicCache<A extends unknown[], R>(key: string, fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  const cached = unstable_cache(async (...args: A) => encode(await fn(...args)), ["cms-public", BUILD_ID, key], { tags: [PUBLIC_TAG], revalidate: REVALIDATE_SECONDS });
  return async (...args: A) => {
    try {
      return decode(await cached(...args)) as R;
    } catch (e) {
      // Outside a Next.js request (scripts, tests) there is no cache store.
      if (e instanceof Error && /incrementalCache|static generation store|workStore/i.test(e.message)) return fn(...args);
      throw e;
    }
  };
}

/** Empties the public cache. Safe to call from server actions and route handlers. */
export function revalidatePublic() {
  try {
    revalidateTag(PUBLIC_TAG, { expire: 0 });
  } catch (e) {
    if (!(e instanceof Error && /static generation store|workStore|outside a request/i.test(e.message))) throw e;
  }
}

/** revalidatePath plus emptying the public cache: what admin mutations call. */
export function revalidate(path: string, type?: "page" | "layout") {
  revalidatePath(path, type);
  revalidatePublic();
}
