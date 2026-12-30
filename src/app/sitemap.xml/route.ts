/** XML sitemap generated from the database for the requesting site (tenant). */
import { and, eq, inArray, lte, sql, desc } from "drizzle-orm";
import { db } from "@/db";
import { categories, contentTypes, entries, pages, postCategories, posts, postTags, tags } from "@/db/schema";
import { entryIsLive } from "@/modules/entries/queries";
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { postPath } from "@/lib/permalink";
import { isLive } from "@/modules/public/queries";

export const dynamic = "force-dynamic";
const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export async function GET() {
  const site = await getPublicSite();
  if (!site) return new Response("Not found", { status: 404 });
  const s = await getSettings(site.id);
  const base = (s.general.siteUrl || site.baseUrl).replace(/\/$/, "");
  const [postRows, pageRows, catRows, tagRows, entryRows, typeRows, usedCats, usedTags] = await Promise.all([
    db.select({ slug: posts.slug, publishedAt: posts.publishedAt, updatedAt: posts.updatedAt, seo: posts.seo }).from(posts).where(and(eq(posts.siteId, site.id), isLive())).orderBy(desc(posts.publishedAt)).limit(45000),
    db.select({ slug: pages.slug, updatedAt: pages.updatedAt, seo: pages.seo }).from(pages).where(and(eq(pages.siteId, site.id), inArray(pages.status, ["published", "scheduled"]), lte(pages.publishedAt, sql`now()`))),
    db.select({ id: categories.id, parentId: categories.parentId, slug: categories.slug, updatedAt: categories.updatedAt }).from(categories).where(eq(categories.siteId, site.id)),
    db.select({ id: tags.id, slug: tags.slug, updatedAt: tags.updatedAt }).from(tags).where(eq(tags.siteId, site.id)),
    db.select({ slug: entries.slug, updatedAt: entries.updatedAt, seo: entries.seo, typeKey: contentTypes.key }).from(entries).innerJoin(contentTypes, eq(contentTypes.id, entries.typeId)).where(and(eq(entries.siteId, site.id), entryIsLive())).limit(20000),
    db.select({ key: contentTypes.key, updatedAt: contentTypes.updatedAt }).from(contentTypes).where(and(eq(contentTypes.siteId, site.id), eq(contentTypes.hasArchive, true))),
    db.selectDistinct({ id: postCategories.categoryId }).from(postCategories).innerJoin(posts, eq(posts.id, postCategories.postId)).where(and(eq(posts.siteId, site.id), isLive())),
    db.selectDistinct({ id: postTags.tagId }).from(postTags).innerJoin(posts, eq(posts.id, postTags.postId)).where(and(eq(posts.siteId, site.id), isLive())),
  ]);
  // Empty categories and tags are left out (their pages are noindex). A category page
  // also lists its subcategories' posts, so every ancestor of a used category counts.
  const parentOf = new Map(catRows.map((c) => [c.id, c.parentId]));
  const liveCats = new Set<string>();
  for (const { id } of usedCats) for (let c: string | null | undefined = id; c && !liveCats.has(c); c = parentOf.get(c)) liveCats.add(c);
  const liveTags = new Set(usedTags.map((t) => t.id));
  const urls: { loc: string; lastmod?: Date; priority: string; freq: string }[] = [
    { loc: `${base}/`, lastmod: postRows[0]?.updatedAt, priority: "1.0", freq: "daily" },
    ...postRows.filter((p) => !p.seo?.noindex).map((p) => ({ loc: base + postPath(p, s.writing.permalinkStructure), lastmod: p.updatedAt, priority: "0.8", freq: "weekly" })),
    ...pageRows.filter((p) => !p.seo?.noindex).map((p) => ({ loc: `${base}/${p.slug}`, lastmod: p.updatedAt, priority: "0.6", freq: "monthly" })),
    ...catRows.filter((c) => liveCats.has(c.id)).map((c) => ({ loc: `${base}/category/${c.slug}`, lastmod: c.updatedAt, priority: "0.5", freq: "weekly" })),
    ...tagRows.filter((t) => liveTags.has(t.id)).map((t) => ({ loc: `${base}/tag/${t.slug}`, lastmod: t.updatedAt, priority: "0.3", freq: "weekly" })),
    ...typeRows.map((t) => ({ loc: `${base}/${t.key}`, lastmod: t.updatedAt, priority: "0.5", freq: "weekly" })),
    ...entryRows.filter((e) => !e.seo?.noindex).map((e) => ({ loc: `${base}/${e.typeKey}/${e.slug}`, lastmod: e.updatedAt, priority: "0.6", freq: "monthly" })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.toISOString()}</lastmod>` : ""}<changefreq>${u.freq}</changefreq><priority>${u.priority}</priority></url>`).join("\n")}
</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=600" } });
}
