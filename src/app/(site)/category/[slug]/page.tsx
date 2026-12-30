import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { categories, media } from "@/db/schema";
import { getPublicSite } from "@/lib/tenant";
import { getSiteContext, listPublishedPosts } from "@/modules/public/queries";
import { buildMetadata, redirectOrNotFound } from "@/modules/seo/metadata";
import { getThemeModule } from "@/themes/registry";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

async function load(slug: string) {
  const site = await getPublicSite();
  if (!site) return null;
  const all = await db.select({ c: categories, imageUrl: media.url }).from(categories).leftJoin(media, eq(media.id, categories.imageId)).where(eq(categories.siteId, site.id));
  const hit = all.find((x) => x.c.slug === slug);
  if (!hit) return { site, cat: null, ids: [] as string[], parent: null };
  // include descendants (hierarchical categories)
  const ids = [hit.c.id];
  for (let i = 0; i < ids.length; i++) for (const x of all) if (x.c.parentId === ids[i]) ids.push(x.c.id);
  const parent = hit.c.parentId ? all.find((x) => x.c.id === hit.c.parentId)?.c ?? null : null;
  return { site, cat: { ...hit.c, imageUrl: hit.imageUrl }, ids, parent };
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const r = await load(decodeURIComponent(slug));
  if (!r?.cat) return {};
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const { total } = await listPublishedPosts({ siteId: r.site.id, categoryIds: r.ids, page });
  return buildMetadata({ site: r.site, title: page > 1 ? `${r.cat.name} – Halaman ${page}` : r.cat.name, description: r.cat.description, path: `/category/${r.cat.slug}${page > 1 ? `?page=${page}` : ""}`, image: r.cat.imageUrl, noindex: !total });
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const r = await load(decodeURIComponent(slug));
  if (!r) notFound();
  if (!r.cat) return redirectOrNotFound(r.site.id, `/category/${slug}`);
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const [ctx, list] = await Promise.all([getSiteContext(r.site), listPublishedPosts({ siteId: r.site.id, categoryIds: r.ids, page })]);
  return getThemeModule(ctx.codeTheme).Listing({
    site: ctx, total: list.total, kind: "category", heading: r.cat.name, description: r.cat.description, posts: list.posts, page, totalPages: list.totalPages, basePath: `/category/${r.cat.slug}`,
    breadcrumbs: [{ label: "Beranda", href: "/" }, ...(r.parent ? [{ label: r.parent.name, href: `/category/${r.parent.slug}` }] : []), { label: r.cat.name }],
  });
}

