/**
 * Permalink resolver. Handles all permalink structures:
 *   /:slug              → page or post (plain)
 *   /blog/:slug         → post (blog)
 *   /:yyyy/:mm/:slug    → post (date)
 *   /:type              → archive of a custom content type (when no page/post has that slug)
 *   /:type/:slug        → custom content entry
 * Unknown paths fall through to the Redirect Manager, then 404.
 */
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getPublishedPage, getPublishedPost } from "@/modules/public/queries";
import { renderEntry, renderEntryArchive, renderPage, renderPost } from "@/modules/public/render";
import { getContentTypeByKey, getPublishedEntry } from "@/modules/entries/queries";
import { buildMetadata, redirectOrNotFound } from "@/modules/seo/metadata";
import { stripHtml, truncate } from "@/lib/utils";

type Props = { params: Promise<{ slug: string[] }>; searchParams: Promise<{ page?: string }> };

async function resolve(segments: string[]) {
  const site = await getPublicSite();
  if (!site) return null;
  const slug = segments.at(-1)!;
  if (segments.length === 1) {
    const page = await getPublishedPage(site.id, slug);
    if (page) return { site, kind: "page" as const, page };
  }
  const valid = segments.length === 1 || (segments.length === 2 && segments[0] === "blog") || (segments.length === 3 && /^\d{4}$/.test(segments[0]) && /^\d{2}$/.test(segments[1]));
  if (valid) {
    const post = await getPublishedPost(site.id, slug);
    if (post) return { site, kind: "post" as const, post };
  }
  if (segments.length === 1) {
    const type = await getContentTypeByKey(site.id, slug);
    if (type?.hasArchive) return { site, kind: "archive" as const, type };
  }
  if (segments.length === 2) {
    const entry = await getPublishedEntry(site.id, segments[0], slug);
    if (entry) return { site, kind: "entry" as const, entry };
  }
  return { site, kind: "none" as const };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await resolve((await params).slug.map(decodeURIComponent));
  if (!r || r.kind === "none") return { title: "Tidak ditemukan", robots: { index: false } };
  if (r.kind === "archive") return buildMetadata({ site: r.site, title: r.type.name, description: r.type.description, path: `/${r.type.key}` });
  if (r.kind === "entry") {
    const e = r.entry.entry;
    return buildMetadata({ site: r.site, title: e.title, description: e.excerpt || truncate(stripHtml(e.content), 160), path: r.entry.url, seo: e.seo, image: r.entry.image?.url });
  }
  if (r.kind === "page") {
    const p = r.page.page;
    return buildMetadata({ site: r.site, title: p.title, description: truncate(stripHtml(p.content), 160), path: `/${p.slug}`, seo: p.seo, image: r.page.image?.url, language: p.language, translations: Object.fromEntries(r.page.translations.map((t) => [t.language, t.url])) });
  }
  const { post, url, image, author, tags } = r.post;
  return buildMetadata({
    site: r.site, title: post.title, description: post.excerpt || truncate(stripHtml(post.content), 160), path: url, seo: post.seo, image: image?.url,
    language: post.language, translations: Object.fromEntries(r.post.translations.map((t) => [t.language, t.url])),
    type: "article", publishedTime: post.publishedAt, modifiedTime: post.updatedAt, authors: author ? [author.name] : [], tags: tags.map((t) => t.name),
  });
}

export default async function Permalink({ params, searchParams }: Props) {
  const segments = (await params).slug.map(decodeURIComponent);
  const r = await resolve(segments);
  if (!r) notFound();
  if (r.kind === "page") return renderPage(r.site, r.page);
  if (r.kind === "archive") return renderEntryArchive(r.site, r.type, Math.max(1, Number((await searchParams).page ?? 1) || 1));
  if (r.kind === "entry") return renderEntry(r.site, r.entry);
  if (r.kind === "post") {
    // Canonicalise to the configured permalink structure.
    const requested = "/" + segments.join("/");
    if (requested !== r.post.url) permanentRedirect(r.post.url);
    return renderPost(r.site, r.post);
  }
  return redirectOrNotFound(r.site.id, "/" + segments.join("/"));
}
