import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getSiteContext, listPublishedPosts } from "@/modules/public/queries";
import { buildMetadata } from "@/modules/seo/metadata";
import { getThemeModule } from "@/themes/registry";

type Props = { searchParams: Promise<{ q?: string; page?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const site = await getPublicSite();
  if (!site) return {};
  const { q } = await searchParams;
  return buildMetadata({ site, title: q ? `Hasil pencarian “${q}”` : "Cari", path: "/search", noindex: true });
}

export default async function SearchPage({ searchParams }: Props) {
  const site = await getPublicSite();
  if (!site) notFound();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const ctx = await getSiteContext(site);
  const list = q ? await listPublishedPosts({ siteId: site.id, q, page }) : { posts: [], totalPages: 1, total: 0 };
  const corrected = "corrected" in list && list.corrected ? ` · menampilkan hasil untuk “${list.corrected}”` : "";
  return getThemeModule(ctx.codeTheme).Listing({
    site: ctx, total: list.total, kind: "search", heading: q ? `Hasil untuk “${q}”` : "Cari artikel", description: q ? `${list.total} artikel ditemukan${corrected}` : null,
    posts: list.posts, page, totalPages: list.totalPages, basePath: "/search", query: q, breadcrumbs: [{ label: "Beranda", href: "/" }, { label: "Pencarian" }],
  });
}
