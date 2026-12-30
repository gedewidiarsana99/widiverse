/** Public and admin reads for custom content types and entries. */
import "server-only";
import { and, asc, count, desc, eq, inArray, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentTypes, entries, media, type ContentFieldDef } from "@/db/schema";
import { readingTime } from "@/lib/utils";
import type { PostCardData } from "@/themes/types";

export const entryIsLive = () => and(inArray(entries.status, ["published", "scheduled"]), lte(entries.publishedAt, sql`now()`));

export async function listContentTypes(siteId: string) {
  return db.select().from(contentTypes).where(eq(contentTypes.siteId, siteId)).orderBy(asc(contentTypes.name));
}

export async function getContentTypeByKey(siteId: string, key: string) {
  const [t] = await db.select().from(contentTypes).where(and(eq(contentTypes.siteId, siteId), eq(contentTypes.key, key)));
  return t ?? null;
}

export async function getPublishedEntry(siteId: string, typeKey: string, slug: string, opts: { includeDrafts?: boolean; id?: string } = {}) {
  const [row] = await db
    .select({ entry: entries, type: contentTypes })
    .from(entries)
    .innerJoin(contentTypes, eq(contentTypes.id, entries.typeId))
    .where(and(
      eq(entries.siteId, siteId),
      opts.id ? eq(entries.id, opts.id) : and(eq(contentTypes.key, typeKey), eq(entries.slug, slug)),
      opts.includeDrafts ? undefined : entryIsLive(),
    ));
  if (!row) return null;
  const [img] = row.entry.featuredImageId ? await db.select().from(media).where(eq(media.id, row.entry.featuredImageId)) : [];
  return { ...row, image: img ?? null, url: `/${row.type.key}/${row.entry.slug}` };
}

export async function listPublishedEntries(siteId: string, typeId: string, typeKey: string, page = 1, perPage = 12): Promise<{ posts: PostCardData[]; total: number; totalPages: number }> {
  const where = and(eq(entries.siteId, siteId), eq(entries.typeId, typeId), entryIsLive());
  const [rows, [{ total }]] = await Promise.all([
    db.select({ e: entries, imgUrl: media.url, imgAlt: media.alt, imgW: media.width, imgH: media.height })
      .from(entries).leftJoin(media, eq(media.id, entries.featuredImageId)).where(where)
      .orderBy(desc(entries.publishedAt)).limit(perPage).offset((page - 1) * perPage),
    db.select({ total: count() }).from(entries).where(where),
  ]);
  return {
    total,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
    posts: rows.map(({ e, imgUrl, imgAlt, imgW, imgH }) => ({
      id: e.id, title: e.title, slug: e.slug, url: `/${typeKey}/${e.slug}`, excerpt: e.excerpt, publishedAt: e.publishedAt, viewCount: 0,
      author: null, categories: [], readingMinutes: readingTime(e.content),
      featuredImage: imgUrl ? { url: imgUrl, alt: imgAlt, width: imgW, height: imgH } : null,
    })),
  };
}

/** Admin list of entries of one type. */
export async function listEntriesAdmin(siteId: string, typeId: string, opts: { status?: string; q?: string; page?: number }) {
  const per = 20;
  const page = Math.max(1, opts.page ?? 1);
  const where = and(
    eq(entries.siteId, siteId), eq(entries.typeId, typeId),
    opts.status && opts.status !== "all" ? eq(entries.status, opts.status as "draft") : ne(entries.status, "trash"),
    opts.q ? sql`${entries.title} ilike ${"%" + opts.q + "%"}` : undefined,
  );
  const [rows, [{ total }]] = await Promise.all([
    db.select({ id: entries.id, title: entries.title, slug: entries.slug, status: entries.status, publishedAt: entries.publishedAt, updatedAt: entries.updatedAt })
      .from(entries).where(where).orderBy(desc(sql`coalesce(${entries.publishedAt}, ${entries.updatedAt})`)).limit(per).offset((page - 1) * per),
    db.select({ total: count() }).from(entries).where(where),
  ]);
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / per)) };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Field values as an escaped definition list, placed above the entry content. */
export function fieldsHtml(defs: ContentFieldDef[], values: Record<string, unknown>) {
  const items: string[] = [];
  for (const f of defs) {
    const v = values[f.key];
    if (v === undefined || v === null || v === "" || (f.type === "boolean" && v !== true && v !== false)) continue;
    let html: string;
    switch (f.type) {
      case "boolean": html = v ? "Ya" : "Tidak"; break;
      case "number": html = esc(Number(v).toLocaleString("id-ID")); break;
      case "date": html = esc(new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" }).format(new Date(String(v)))); break;
      case "url": html = `<a href="${esc(String(v))}" rel="noopener nofollow" target="_blank">${esc(String(v).replace(/^https?:\/\//, ""))}</a>`; break;
      case "email": html = `<a href="mailto:${esc(String(v))}">${esc(String(v))}</a>`; break;
      case "image": html = `<img src="${esc(String(v))}" alt="${esc(f.label)}" loading="lazy" />`; break;
      case "textarea": html = esc(String(v)).replace(/\n/g, "<br />"); break;
      default: html = esc(String(v));
    }
    items.push(`<div class="cms-field cms-field--${f.type}"><dt>${esc(f.label)}</dt><dd>${html}</dd></div>`);
  }
  return items.length ? `<dl class="cms-fields">${items.join("")}</dl>` : "";
}
