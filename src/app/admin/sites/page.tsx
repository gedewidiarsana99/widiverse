import { asc, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { siteDomains, sites, themes } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { SitesManager } from "./sites-manager";

export const metadata = { title: "Website" };

export default async function SitesPage() {
  const ctx = await requireAdmin("sites.manage");
  const [rows, domains, themeRows] = await Promise.all([
    db.select({ id: sites.id, name: sites.name, description: sites.description, themeKey: sites.themeKey, isDefault: sites.isDefault, posts: sql<number>`(select count(*)::int from posts p where p.site_id = "sites"."id")` }).from(sites).where(isNull(sites.deletedAt)).orderBy(asc(sites.createdAt)),
    db.select().from(siteDomains).orderBy(asc(siteDomains.id)),
    db.select({ key: themes.key, name: themes.name }).from(themes),
  ]);
  return (
    <>
      <PageHeader title="Website (Multi-site)" description="Setiap website memiliki domain, tema, konten, pengguna, media, dan pengaturan sendiri (tenant terisolasi)." />
      <SitesManager
        sites={rows.map((s) => ({ ...s, domains: domains.filter((d) => d.siteId === s.id).sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).map((d) => d.domain) }))}
        themes={themeRows}
        currentSiteId={ctx.site.id}
      />
    </>
  );
}
