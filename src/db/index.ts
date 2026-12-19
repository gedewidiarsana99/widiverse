/**
 * Database client.
 *
 * DATABASE_URL=postgres://...   → node-postgres pool (production / Docker)
 * DATABASE_URL=pglite:./.pglite → embedded PostgreSQL (PGlite) for local dev
 *                                 without a Postgres server. Single process only.
 */
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __cmsDb?: DB };

function createDb(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  if (url.startsWith("pglite:")) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PGlite } = require("@electric-sql/pglite");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require("drizzle-orm/pglite");
    const dir = url.slice("pglite:".length) || "./.pglite";
    const pg = new PGlite(dir);
    // PGlite keeps data in memory and flushes it on close: being killed mid-write
    // can corrupt the folder, so close it cleanly when the process is stopped.
    let closing = false;
    const shutdown = (signal: NodeJS.Signals) => {
      if (closing) return;
      closing = true;
      pg.close().catch(() => {}).finally(() => process.kill(process.pid, signal));
    };
    for (const sig of ["SIGINT", "SIGTERM"] as const) process.once(sig, shutdown);
    return drizzle(pg, { schema }) as DB;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pool } = require("pg");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/node-postgres");
  const pool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
  return drizzle(pool, { schema }) as DB;
}

const getDb = (): DB => (globalForDb.__cmsDb ??= createDb());

/**
 * Lazy handle: the connection is opened on first use, not on import, so
 * `next build` (which imports server modules in several workers) never touches
 * the database and needs no DATABASE_URL.
 */
export const db: DB = new Proxy({} as DB, {
  get(_, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});
export { schema };
