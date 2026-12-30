/**
 * Optional automatic internal linking: links the first plain-text mention of
 * another post's title (or a tag name pointing to its tag page) once per article.
 */
import "server-only";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { posts, tags } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { postPath } from "@/lib/permalink";
import { isLive } from "@/modules/public/queries";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function addInternalLinks(siteId: string, postId: string, html: string): Promise<string> {
  const s = await getSettings(siteId);
  const candidates = await db.select({ title: posts.title, slug: posts.slug, publishedAt: posts.publishedAt }).from(posts).where(and(eq(posts.siteId, siteId), isLive(), ne(posts.id, postId))).orderBy(desc(posts.viewCount)).limit(50);
  const tagRows = await db.select({ name: tags.name, slug: tags.slug }).from(tags).where(eq(tags.siteId, siteId)).limit(50);
  const targets = [
    ...candidates.filter((c) => c.title.length >= 8).map((c) => ({ text: c.title, href: postPath(c, s.writing.permalinkStructure) })),
    ...tagRows.filter((t) => t.name.length >= 4).map((t) => ({ text: t.name, href: `/tag/${t.slug}` })),
  ];
  let linked = 0;
  // Split into tags / text, never touching text inside <a>, headings or code.
  const parts = html.split(/(<[^>]+>)/g);
  let skipDepth = 0;
  const used = new Set<string>();
  for (let i = 0; i < parts.length && linked < 5; i++) {
    const p = parts[i];
    if (p.startsWith("<")) {
      if (/^<(a|h[1-6]|code|pre|summary)\b/i.test(p)) skipDepth++;
      else if (/^<\/(a|h[1-6]|code|pre|summary)>/i.test(p)) skipDepth = Math.max(0, skipDepth - 1);
      continue;
    }
    if (skipDepth || !p.trim()) continue;
    for (const t of targets) {
      if (used.has(t.href)) continue;
      const re = new RegExp(`\\b(${esc(t.text)})\\b`, "i");
      if (re.test(parts[i])) {
        parts[i] = parts[i].replace(re, `<a href="${t.href}">$1</a>`);
        used.add(t.href);
        linked++;
        break;
      }
    }
  }
  return parts.join("");
}
