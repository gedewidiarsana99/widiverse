/** XML sitemap generated from the database for the requesting site (tenant). */
import { and, eq, inArray, lte, sql, desc } from "drizzle-orm";
import { db } from "@/db";
import { categories, pages, posts, tags } from "@/db/schema";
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
  const [postRows, pageRows, catRows, tagRows] = await Promise.all([
    db.select({ slug: posts.slug, publishedAt: posts.publishedAt, updatedAt: posts.updatedAt, seo: posts.seo }).from(posts).where(and(eq(posts.siteId, site.id), isLive())).orderBy(desc(posts.publishedAt)).limit(45000),
    db.select({ slug: pages.slug, updatedAt: pages.updatedAt, seo: pages.seo }).from(pages).where(and(eq(pages.siteId, site.id), inArray(pages.status, ["published", "scheduled"]), lte(pages.publishedAt, sql`now()`))),
    db.select({ slug: categories.slug, updatedAt: categories.updatedAt }).from(categories).where(eq(categories.siteId, site.id)),
    db.select({ slug: tags.slug, updatedAt: tags.updatedAt }).from(tags).where(eq(tags.siteId, site.id)),
  ]);
  const urls: { loc: string; lastmod?: Date; priority: string; freq: string }[] = [
    { loc: `${base}/`, lastmod: postRows[0]?.updatedAt, priority: "1.0", freq: "daily" },
    ...postRows.filter((p) => !p.seo?.noindex).map((p) => ({ loc: base + postPath(p, s.writing.permalinkStructure), lastmod: p.updatedAt, priority: "0.8", freq: "weekly" })),
    ...pageRows.filter((p) => !p.seo?.noindex).map((p) => ({ loc: `${base}/${p.slug}`, lastmod: p.updatedAt, priority: "0.6", freq: "monthly" })),
    ...catRows.map((c) => ({ loc: `${base}/category/${c.slug}`, lastmod: c.updatedAt, priority: "0.5", freq: "weekly" })),
    ...tagRows.map((t) => ({ loc: `${base}/tag/${t.slug}`, lastmod: t.updatedAt, priority: "0.3", freq: "weekly" })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.toISOString()}</lastmod>` : ""}<changefreq>${u.freq}</changefreq><priority>${u.priority}</priority></url>`).join("\n")}
</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=600" } });
}
