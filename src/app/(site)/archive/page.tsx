import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { posts } from "@/db/schema";
import { getPublicSite } from "@/lib/tenant";
import { getSiteContext, isLive } from "@/modules/public/queries";
import { buildMetadata } from "@/modules/seo/metadata";
import { Breadcrumbs, WithSidebar } from "@/themes/shared/parts";

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSite();
  return site ? buildMetadata({ site, title: "Arsip", path: "/archive" }) : {};
}

export default async function ArchiveIndex() {
  const site = await getPublicSite();
  if (!site) notFound();
  const ctx = await getSiteContext(site);
  const rows = await db
    .select({ y: sql<number>`extract(year from ${posts.publishedAt})::int`, m: sql<number>`extract(month from ${posts.publishedAt})::int`, n: count() })
    .from(posts)
    .where(and(eq(posts.siteId, site.id), isLive()))
    .groupBy(sql`1`, sql`2`)
    .orderBy(desc(sql`1`), desc(sql`2`));
  const years = [...new Set(rows.map((r) => r.y))];
  return (
    <WithSidebar site={ctx}>
      <Breadcrumbs items={[{ label: "Beranda", href: "/" }, { label: "Arsip" }]} />
      <h1 className="mb-8 text-3xl font-extrabold tracking-tight">Arsip</h1>
      {years.map((y) => (
        <section key={y} className="mb-8">
          <h2 className="mb-3 text-xl font-bold"><Link href={`/archive/${y}`} className="hover:text-[var(--primary)]">{y}</Link></h2>
          <ul className="grid gap-2 sm:grid-cols-3">
            {rows.filter((r) => r.y === y).map((r) => (
              <li key={r.m}><Link href={`/archive/${y}/${String(r.m).padStart(2, "0")}`} className="flex justify-between rounded-lg border px-3 py-2 text-sm hover:border-[var(--primary)]">{MONTHS[r.m - 1]}<span className="text-[var(--t-muted)]">{r.n}</span></Link></li>
            ))}
          </ul>
        </section>
      ))}
    </WithSidebar>
  );
}
