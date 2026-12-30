import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tags } from "@/db/schema";
import { getPublicSite } from "@/lib/tenant";
import { getSiteContext, listPublishedPosts } from "@/modules/public/queries";
import { buildMetadata, redirectOrNotFound } from "@/modules/seo/metadata";
import { getThemeModule } from "@/themes/registry";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

async function load(slug: string) {
  const site = await getPublicSite();
  if (!site) return null;
  const [tag] = await db.select().from(tags).where(and(eq(tags.siteId, site.id), eq(tags.slug, slug)));
  return { site, tag };
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const r = await load(decodeURIComponent((await params).slug));
  if (!r?.tag) return {};
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const { total } = await listPublishedPosts({ siteId: r.site.id, tagId: r.tag.id, page });
  return buildMetadata({ site: r.site, title: page > 1 ? `#${r.tag.name} – Halaman ${page}` : `#${r.tag.name}`, description: r.tag.description || `Artikel dengan tag ${r.tag.name}`, path: `/tag/${r.tag.slug}${page > 1 ? `?page=${page}` : ""}`, noindex: !total });
}

export default async function TagPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const r = await load(decodeURIComponent(slug));
  if (!r) notFound();
  if (!r.tag) return redirectOrNotFound(r.site.id, `/tag/${slug}`);
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const [ctx, list] = await Promise.all([getSiteContext(r.site), listPublishedPosts({ siteId: r.site.id, tagId: r.tag.id, page })]);
  return getThemeModule(ctx.codeTheme).Listing({
    site: ctx, total: list.total, kind: "tag", heading: `#${r.tag.name}`, description: r.tag.description, posts: list.posts, page, totalPages: list.totalPages, basePath: `/tag/${r.tag.slug}`,
    breadcrumbs: [{ label: "Beranda", href: "/" }, { label: `Tag: ${r.tag.name}` }],
  });
}
