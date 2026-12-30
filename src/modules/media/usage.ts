import { and, eq, or, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { db } from "@/db";
import { categories, entries, newsletterCampaigns, pages, posts, reusableBlocks, siteMembers, siteSettings, themeSettings, users, widgets } from "@/db/schema";

/** Rows looked up per kind of content; the dialog only needs a few names. */
const PER_KIND = 20;

/**
 * Where a media file is used on the site, as short Indonesian labels.
 * Text columns are searched for the storage key without its extension, which
 * also matches the resized copies (`…-640w.webp`) and any storage host.
 */
export async function findMediaUsage(siteId: string, row: { id: string; storageKey: string }): Promise<string[]> {
  const key = row.storageKey.replace(/\.[^./]+$/, "");
  const has = (col: SQLWrapper): SQL => sql`strpos(${col}::text, ${key}) > 0`;
  const name = (kind: string, title: string, status?: string) => `${kind} “${title}”${status === "trash" ? " (di sampah)" : status === "draft" ? " (draf)" : ""}`;

  const [p, pg, en, cat, bl, wi, th, st, nl, us] = await Promise.all([
    db.select({ t: posts.title, s: posts.status }).from(posts).where(and(eq(posts.siteId, siteId), or(eq(posts.featuredImageId, row.id), has(posts.content), has(posts.seo)))).limit(PER_KIND),
    db.select({ t: pages.title, s: pages.status }).from(pages).where(and(eq(pages.siteId, siteId), or(eq(pages.featuredImageId, row.id), has(pages.content), has(pages.seo)))).limit(PER_KIND),
    db.select({ t: entries.title, s: entries.status }).from(entries).where(and(eq(entries.siteId, siteId), or(eq(entries.featuredImageId, row.id), has(entries.content), has(entries.fields), has(entries.seo)))).limit(PER_KIND),
    db.select({ t: categories.name }).from(categories).where(and(eq(categories.siteId, siteId), eq(categories.imageId, row.id))).limit(PER_KIND),
    db.select({ t: reusableBlocks.name }).from(reusableBlocks).where(and(eq(reusableBlocks.siteId, siteId), has(reusableBlocks.content))).limit(PER_KIND),
    db.select({ t: widgets.title, k: widgets.type }).from(widgets).where(and(eq(widgets.siteId, siteId), has(widgets.settings))).limit(PER_KIND),
    db.select({ k: themeSettings.themeKey }).from(themeSettings).where(and(eq(themeSettings.siteId, siteId), has(themeSettings.settings))).limit(PER_KIND),
    db.select({ k: siteSettings.key }).from(siteSettings).where(and(eq(siteSettings.siteId, siteId), has(siteSettings.value))).limit(PER_KIND),
    db.select({ t: newsletterCampaigns.subject }).from(newsletterCampaigns).where(and(eq(newsletterCampaigns.siteId, siteId), has(newsletterCampaigns.content))).limit(PER_KIND),
    db.select({ t: users.name }).from(users).innerJoin(siteMembers, eq(siteMembers.userId, users.id)).where(and(eq(siteMembers.siteId, siteId), has(users.avatarUrl))).limit(PER_KIND),
  ]);
  return [
    ...p.map((r) => name("Artikel", r.t, r.s)),
    ...pg.map((r) => name("Halaman", r.t, r.s)),
    ...en.map((r) => name("Konten", r.t, r.s)),
    ...cat.map((r) => name("Kategori", r.t)),
    ...bl.map((r) => name("Blok", r.t)),
    ...wi.map((r) => name("Widget", r.t || r.k)),
    ...th.map(() => "Kustomisasi tema"),
    ...st.map(() => "Pengaturan situs (logo, favicon, atau gambar bagikan)"),
    ...nl.map((r) => name("Newsletter", r.t)),
    ...us.map((r) => name("Foto profil", r.t)),
  ].filter((x, i, all) => all.indexOf(x) === i);
}
