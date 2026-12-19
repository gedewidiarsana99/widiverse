import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { getPublishedPage, getSiteContext, listPublishedPosts } from "@/modules/public/queries";
import { renderPage } from "@/modules/public/render";
import { buildMetadata, jsonLd } from "@/modules/seo/metadata";
import { getThemeModule } from "@/themes/registry";
import { ViewTracker } from "@/themes/shared/client";
import { db } from "@/db";
import { pages } from "@/db/schema";
import { eq } from "drizzle-orm";

type Props = { searchParams: Promise<{ page?: string }> };

async function staticFront(siteId: string) {
  const s = await getSettings(siteId);
  if (s.reading.homepageDisplay !== "page" || !s.reading.homepagePageId) return null;
  const [p] = await db.select({ slug: pages.slug }).from(pages).where(eq(pages.id, s.reading.homepagePageId));
  return p ? getPublishedPage(siteId, p.slug) : null;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const site = await getPublicSite();
  if (!site) return {};
  const front = await staticFront(site.id);
  const page = Number((await searchParams).page ?? 1);
  if (front) return buildMetadata({ site, title: front.page.title, path: "/", seo: front.page.seo });
  return buildMetadata({ site, path: page > 1 ? `/?page=${page}` : "/" });
}

export default async function Home({ searchParams }: Props) {
  const site = await getPublicSite();
  if (!site) notFound();
  const front = await staticFront(site.id);
  if (front) return renderPage(site, front);

  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const ctx = await getSiteContext(site);
  const theme = getThemeModule(ctx.codeTheme);
  const [list, featured] = await Promise.all([
    listPublishedPosts({ siteId: site.id, page }),
    listPublishedPosts({ siteId: site.id, featured: true, perPage: 1 }),
  ]);
  if (page > list.totalPages) notFound();
  const base = ctx.baseUrl.replace(/\/$/, "");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({ "@context": "https://schema.org", "@type": "WebSite", name: ctx.name, url: base, potentialAction: { "@type": "SearchAction", target: `${base}/search?q={search_term_string}`, "query-input": "required name=search_term_string" } })} />
      {theme.Home({ site: ctx, total: list.total, kind: "home", posts: list.posts, featured: featured.posts, page, totalPages: list.totalPages, basePath: "/", breadcrumbs: [] })}
      <ViewTracker />
    </>
  );
}
