import Link from "next/link";
import { and, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { ExternalLink, AlertTriangle, CheckCircle2 } from "lucide-react";
import { db } from "@/db";
import { media, posts, redirects } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { getPublicBaseUrl } from "@/lib/site-url";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSettings } from "@/lib/settings";
import { listBrokenLinks } from "@/modules/links/service";
import { BrokenLinksCard } from "./broken-links-card";
import { RedirectsManager } from "./redirects-manager";
import { adminUrl } from "@/lib/admin-path";

export const metadata = { title: "SEO & Redirect" };

export default async function SeoPage() {
  const ctx = await requireAdmin("seo.manage");
  const base = await getPublicBaseUrl(ctx.site.id);
  const [settings, broken, rows, noDesc, noAlt] = await Promise.all([
    getSettings(ctx.site.id), listBrokenLinks(ctx.site.id),
    db.select().from(redirects).where(eq(redirects.siteId, ctx.site.id)).orderBy(desc(redirects.createdAt)),
    db.select({ id: posts.id, title: posts.title }).from(posts).where(and(eq(posts.siteId, ctx.site.id), eq(posts.status, "published"), sql`coalesce(${posts.seo}->>'description', '') = ''`, or(isNull(posts.excerpt), eq(posts.excerpt, "")))).limit(10),
    db.select({ id: media.id, name: media.filename }).from(media).where(and(eq(media.siteId, ctx.site.id), eq(media.kind, "image"), or(isNull(media.alt), eq(media.alt, "")), ne(media.kind, "document"))).limit(10),
  ]);
  const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: settings.general.timezone });
  const links = [["XML Sitemap", "/sitemap.xml"], ["robots.txt", "/robots.txt"], ["RSS Feed", "/feed.xml"]];
  return (
    <>
      <PageHeader title="SEO & Redirect" description="Sitemap, robots.txt, RSS dibuat otomatis dari database. Kelola redirect 301/302 di sini." />
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>File SEO otomatis</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {links.map(([l, h]) => <a key={h} href={h} target="_blank" className="block rounded-lg border px-3 py-2 hover:bg-muted"><span className="font-medium">{l}</span><span className="flex min-w-0 items-center gap-1 truncate text-xs text-muted-foreground">{base}{h}<ExternalLink className="size-3 shrink-0" /></span></a>)}
            <p className="pt-1 text-xs text-muted-foreground">Kirim sitemap ke Google Search Console. Kode verifikasi diatur di <Link href={adminUrl("/admin/settings")} className="text-primary">Pengaturan › Analitik</Link>.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Artikel tanpa meta description</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            {noDesc.length === 0 ? <p className="flex items-center gap-2 text-emerald-600"><CheckCircle2 className="size-4" /> Semua artikel punya deskripsi</p> : noDesc.map((p) => <Link key={p.id} href={adminUrl(`/admin/posts/${p.id}`)} className="flex items-center gap-2 hover:text-primary"><AlertTriangle className="size-3.5 text-amber-500" />{p.title}</Link>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Gambar tanpa alt text</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            {noAlt.length === 0 ? <p className="flex items-center gap-2 text-emerald-600"><CheckCircle2 className="size-4" /> Semua gambar punya alt text</p> : noAlt.map((m) => <Link key={m.id} href={adminUrl("/admin/media")} className="flex items-center gap-2 truncate hover:text-primary"><AlertTriangle className="size-3.5 shrink-0 text-amber-500" />{m.name}</Link>)}
          </CardContent>
        </Card>
      </div>
      <BrokenLinksCard links={broken.links} scan={broken.scan && { running: broken.scan.running, checked: broken.scan.checked, finishedLabel: broken.scan.finishedAt ? fmt.format(broken.scan.finishedAt) : null }} />
      <RedirectsManager rows={rows.map((r) => ({ id: r.id, source: r.source, destination: r.destination, statusCode: r.statusCode, hits: r.hits }))} />
    </>
  );
}
