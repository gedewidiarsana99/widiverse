/**
 * Body of pages that use the "Peta situs" template: every published page and
 * every published post grouped by category, read fresh on each request so the
 * list stays current without editing the page.
 */
import Link from "next/link";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { pages } from "@/db/schema";
import { getCategoriesIndex } from "@/modules/public/queries";
import type { SiteContext } from "@/themes/types";

export async function SitemapList({ site }: { site: SiteContext }) {
  const [pageRows, categories] = await Promise.all([
    db
      .select({ title: pages.title, slug: pages.slug })
      .from(pages)
      .where(and(eq(pages.siteId, site.siteId), eq(pages.status, "published"), isNull(pages.deletedAt)))
      .orderBy(asc(pages.menuOrder), asc(pages.title)),
    getCategoriesIndex(site.siteId, 1000),
  ]);
  const filled = categories.filter((c) => c.latest.length > 0);
  return (
    <div className="sitemap-list prose-cms">
      <h2>Halaman</h2>
      <ul>
        <li><Link href="/">Beranda</Link></li>
        {pageRows.map((p) => <li key={p.slug}><Link href={`/${p.slug}`}>{p.title}</Link></li>)}
      </ul>
      <h2>Artikel per Kategori</h2>
      {filled.length === 0 && <p>Belum ada artikel yang diterbitkan.</p>}
      {filled.map((c) => (
        <section key={c.id}>
          <h3><Link href={`/category/${c.slug}`}>{c.name}</Link> <span className="sitemap-list__count">({c.latest.length})</span></h3>
          {c.description && <p className="sitemap-list__desc">{c.description}</p>}
          <ul>{c.latest.map((p) => <li key={p.url}><Link href={p.url}>{p.title}</Link></li>)}</ul>
        </section>
      ))}
    </div>
  );
}
