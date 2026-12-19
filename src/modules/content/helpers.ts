import "server-only";
import { and, desc, eq, ne, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { pages, postRevisions, posts } from "@/db/schema";
import { slugify } from "@/lib/utils";
import { RESERVED_SLUGS } from "@/lib/permalink";

/** Returns a slug unique among posts AND pages of the site (they share the URL space). */
export async function uniqueSlug(siteId: string, input: string, exclude?: { type: "post" | "page"; id: string }) {
  let base = slugify(input) || "untitled";
  if (RESERVED_SLUGS.has(base)) base = `${base}-1`;
  const taken = async (slug: string) => {
    const p = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.siteId, siteId), eq(posts.slug, slug), exclude?.type === "post" ? ne(posts.id, exclude.id) : undefined)).limit(1);
    if (p.length) return true;
    const pg = await db.select({ id: pages.id }).from(pages).where(and(eq(pages.siteId, siteId), eq(pages.slug, slug), exclude?.type === "page" ? ne(pages.id, exclude.id) : undefined)).limit(1);
    return pg.length > 0;
  };
  let slug = base;
  for (let i = 2; await taken(slug); i++) slug = `${base}-${i}`;
  return slug;
}

const MAX_REVISIONS = 30;

export async function saveRevision(r: { siteId: string; entityType: "post" | "page"; entityId: string; authorId: string; title: string; excerpt?: string | null; content: string; isAutosave?: boolean }) {
  if (r.isAutosave) {
    await db.delete(postRevisions).where(and(eq(postRevisions.entityId, r.entityId), eq(postRevisions.isAutosave, true)));
  } else {
    const [last] = await db
      .select()
      .from(postRevisions)
      .where(and(eq(postRevisions.entityId, r.entityId), eq(postRevisions.isAutosave, false)))
      .orderBy(desc(postRevisions.createdAt))
      .limit(1);
    if (last && last.title === r.title && last.content === r.content && (last.excerpt ?? "") === (r.excerpt ?? "")) return;
  }
  await db.insert(postRevisions).values({ ...r, isAutosave: !!r.isAutosave });
  // prune old revisions
  const old = await db
    .select({ id: postRevisions.id })
    .from(postRevisions)
    .where(and(eq(postRevisions.entityId, r.entityId), eq(postRevisions.isAutosave, false)))
    .orderBy(desc(postRevisions.createdAt))
    .offset(MAX_REVISIONS);
  if (old.length) await db.delete(postRevisions).where(inArray(postRevisions.id, old.map((o) => o.id)));
}

/** Parse a datetime-local / ISO string; null when empty or invalid. */
export function parseDate(v?: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const nowSql = sql`now()`;
