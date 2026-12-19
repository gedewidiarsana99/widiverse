/** RSS 2.0 feed of the latest published posts. */
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { getPublishedPost, listPublishedPosts } from "@/modules/public/queries";

export const dynamic = "force-dynamic";
const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
const cdata = (s: string) => `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;

export async function GET() {
  const site = await getPublicSite();
  if (!site) return new Response("Not found", { status: 404 });
  const s = await getSettings(site.id);
  const base = (s.general.siteUrl || site.baseUrl).replace(/\/$/, "");
  const { posts } = await listPublishedPosts({ siteId: site.id, perPage: s.reading.feedItems });
  const items = await Promise.all(
    posts.map(async (p) => {
      const full = await getPublishedPost(site.id, p.slug);
      return `<item><title>${esc(p.title)}</title><link>${base}${p.url}</link><guid isPermaLink="false">${p.id}</guid>${p.publishedAt ? `<pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>` : ""}${p.author ? `<dc:creator>${esc(p.author.name)}</dc:creator>` : ""}${p.categories.map((c) => `<category>${esc(c.name)}</category>`).join("")}<description>${cdata(p.excerpt ?? "")}</description><content:encoded>${cdata(full?.post.content ?? "")}</content:encoded></item>`;
    }),
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel><title>${esc(s.general.siteName)}</title><link>${base}</link><description>${esc(s.general.tagline)}</description><language>${s.general.language}</language><atom:link href="${base}/feed.xml" rel="self" type="application/rss+xml"/>
${items.join("\n")}
</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}
