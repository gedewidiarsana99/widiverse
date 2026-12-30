import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { redirects } from "@/db/schema";

/** True when visitors could already open the row at its public address. */
export function wasPublic(row: { status: string; publishedAt: Date | null } | null | undefined): boolean {
  if (!row) return false;
  return row.status === "published" || (row.status === "scheduled" && !!row.publishedAt && row.publishedAt <= new Date());
}

/**
 * Keeps old links working after a public address changes from `from` to `to`.
 * Earlier redirects to `from` are pointed straight at `to`, so renaming twice
 * makes no chain, and one that starts at `to` is removed, so renaming back
 * makes no loop. `live` is false for drafts: nobody has their old address.
 * Returns whether a redirect from the old address was saved.
 */
export async function redirectMovedPath(siteId: string, from: string, to: string, live = true): Promise<boolean> {
  if (from === to) return false;
  await db.transaction(async (tx) => {
    await tx.delete(redirects).where(and(eq(redirects.siteId, siteId), eq(redirects.source, to)));
    await tx.update(redirects).set({ destination: to }).where(and(eq(redirects.siteId, siteId), eq(redirects.destination, from)));
    if (live) {
      await tx.insert(redirects).values({ siteId, source: from, destination: to, statusCode: 301 })
        .onConflictDoUpdate({ target: [redirects.siteId, redirects.source], set: { destination: to, statusCode: 301 } });
    }
  });
  return live;
}
