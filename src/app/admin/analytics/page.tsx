import Link from "next/link";
import { and, desc, eq, gte, inArray, lt, sql, sum } from "drizzle-orm";
import { format, subDays } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { db } from "@/db";
import { pages, pageViewsDaily, posts, siteStatsDaily, trafficDaily } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { adminUrl } from "@/lib/admin-path";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TrafficChart } from "../dashboard-charts";

export const metadata = { title: "Statistik" };

const RANGES = [7, 30, 90, 365] as const;
const DIMENSIONS = [
  ["referrer", "Sumber pengunjung", "Situs asal pengunjung. \"(langsung)\" berarti mengetik alamat, bookmark, atau aplikasi."],
  ["campaign", "Kampanye (utm_source)", "Dari tautan yang diberi ?utm_source=…"],
  ["device", "Perangkat", null],
  ["browser", "Browser", null],
  ["os", "Sistem operasi", null],
  ["country", "Negara", "Butuh Cloudflare (atau proxy yang mengirim header negara) di depan situs."],
] as const;

const COUNTRY = new Intl.DisplayNames(["id"], { type: "region" });
const countryName = (code: string) => { try { return COUNTRY.of(code) ?? code; } catch { return code; } };

function BarList({ rows, total, label }: { rows: { name: React.ReactNode; key: string; views: number }[]; total: number; label?: (k: string) => React.ReactNode }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">Belum ada data.</p>;
  const max = Math.max(...rows.map((r) => r.views));
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.key} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-md px-2.5 py-1.5 text-sm">
          <span className="absolute inset-y-0 left-0 rounded-md bg-primary/10" style={{ width: `${(r.views / max) * 100}%` }} aria-hidden />
          <span className="relative min-w-0 truncate">{label ? label(r.key) : r.name}</span>
          <span className="relative shrink-0 tabular-nums text-muted-foreground">
            {r.views.toLocaleString("id-ID")} <span className="text-xs">({total ? Math.round((r.views / total) * 100) : 0}%)</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Delta({ now, before }: { now: number; before: number }) {
  if (!before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return <span className={cn("ml-2 text-xs font-medium", pct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{pct >= 0 ? "▲" : "▼"} {Math.abs(pct)}%</span>;
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const ctx = await requireAdmin("analytics.view");
  const siteId = ctx.site.id;
  const wanted = (await searchParams).range;
  const range = RANGES.find((r) => String(r) === wanted) ?? 30;
  const since = format(subDays(new Date(), range - 1), "yyyy-MM-dd");
  const prevSince = format(subDays(new Date(), range * 2 - 1), "yyyy-MM-dd");

  const [[totals], [prev], daily, topPages, dims] = await Promise.all([
    db.select({ views: sum(siteStatsDaily.views), visitors: sum(siteStatsDaily.visitors) }).from(siteStatsDaily).where(and(eq(siteStatsDaily.siteId, siteId), gte(siteStatsDaily.day, since))),
    db.select({ views: sum(siteStatsDaily.views), visitors: sum(siteStatsDaily.visitors) }).from(siteStatsDaily).where(and(eq(siteStatsDaily.siteId, siteId), gte(siteStatsDaily.day, prevSince), lt(siteStatsDaily.day, since))),
    db.select().from(siteStatsDaily).where(and(eq(siteStatsDaily.siteId, siteId), gte(siteStatsDaily.day, since))).orderBy(siteStatsDaily.day),
    db.select({ path: pageViewsDaily.path, views: sql<number>`sum(${pageViewsDaily.views})::int` }).from(pageViewsDaily)
      .where(and(eq(pageViewsDaily.siteId, siteId), gte(pageViewsDaily.day, since))).groupBy(pageViewsDaily.path).orderBy(desc(sql`2`)).limit(20),
    db.select({ dimension: trafficDaily.dimension, value: trafficDaily.value, views: sql<number>`sum(${trafficDaily.views})::int` }).from(trafficDaily)
      .where(and(eq(trafficDaily.siteId, siteId), gte(trafficDaily.day, since))).groupBy(trafficDaily.dimension, trafficDaily.value).orderBy(desc(sql`3`)),
  ]);

  // Titles for top pages: match the last path segment against post/page slugs.
  const slugs = [...new Set(topPages.map((p) => p.path.split("/").filter(Boolean).pop() ?? "").filter(Boolean))];
  const titled = slugs.length
    ? [
        ...(await db.select({ slug: posts.slug, title: posts.title }).from(posts).where(and(eq(posts.siteId, siteId), inArray(posts.slug, slugs)))),
        ...(await db.select({ slug: pages.slug, title: pages.title }).from(pages).where(and(eq(pages.siteId, siteId), inArray(pages.slug, slugs)))),
      ]
    : [];
  const titleOf = new Map(titled.map((t) => [t.slug, t.title]));

  const views = Number(totals?.views ?? 0);
  const visitors = Number(totals?.visitors ?? 0);
  const dailyMap = new Map(daily.map((d) => [d.day, d]));
  const chartDays = Math.min(range, 90);
  const chart = Array.from({ length: chartDays }, (_, i) => {
    const d = format(subDays(new Date(), chartDays - 1 - i), "yyyy-MM-dd");
    const row = dailyMap.get(d);
    return { day: format(new Date(d), "d MMM", { locale: localeId }), views: row?.views ?? 0, visitors: row?.visitors ?? 0 };
  });
  const pageTotal = topPages.reduce((a, p) => a + p.views, 0);

  return (
    <>
      <PageHeader
        title="Statistik"
        description="Tayangan dan pengunjung situs ini. Bot dan crawler tidak dihitung."
        actions={
          <div className="flex gap-1 rounded-lg border p-1 text-sm">
            {RANGES.map((r) => (
              <Link key={r} href={adminUrl(`/admin/analytics?range=${r}`)} className={cn("rounded-md px-2.5 py-1", r === range ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>
                {r === 365 ? "1 tahun" : `${r} hari`}
              </Link>
            ))}
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent><p className="text-sm text-muted-foreground">Tayangan</p><p className="mt-1 text-2xl font-semibold">{views.toLocaleString("id-ID")}<Delta now={views} before={Number(prev?.views ?? 0)} /></p></CardContent></Card>
        <Card><CardContent><p className="text-sm text-muted-foreground">Pengunjung harian (dijumlah)</p><p className="mt-1 text-2xl font-semibold">{visitors.toLocaleString("id-ID")}<Delta now={visitors} before={Number(prev?.visitors ?? 0)} /></p></CardContent></Card>
        <Card><CardContent><p className="text-sm text-muted-foreground">Tayangan per pengunjung</p><p className="mt-1 text-2xl font-semibold">{visitors ? (views / visitors).toFixed(1) : "–"}</p></CardContent></Card>
      </div>
      <Card className="mt-4">
        <CardHeader><CardTitle>Lalu lintas {chartDays < range ? `${chartDays} hari terakhir` : ""}</CardTitle></CardHeader>
        <CardContent><TrafficChart data={chart} /></CardContent>
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Halaman terpopuler</CardTitle></CardHeader>
          <CardContent>
            <BarList
              total={pageTotal}
              rows={topPages.map((p) => {
                const t = titleOf.get(p.path.split("/").filter(Boolean).pop() ?? "");
                return { key: p.path, views: p.views, name: <a href={p.path} target="_blank" rel="noreferrer" className="hover:underline">{t ? <>{t} <span className="text-xs text-muted-foreground">{p.path}</span></> : p.path === "/" ? "Beranda" : p.path}</a> };
              })}
            />
          </CardContent>
        </Card>
        {DIMENSIONS.map(([key, title, hint]) => {
          const rows = dims.filter((d) => d.dimension === key);
          const total = rows.reduce((a, r) => a + r.views, 0);
          return (
            <Card key={key}>
              <CardHeader><CardTitle>{title}</CardTitle>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</CardHeader>
              <CardContent>
                <BarList total={total} rows={rows.slice(0, 10).map((r) => ({ key: r.value, views: r.views, name: key === "country" ? countryName(r.value) : r.value }))} />
              </CardContent>
            </Card>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Rincian halaman, sumber, perangkat, dan negara mulai dicatat sejak fitur ini dipasang; data lebih lama hanya punya total harian. Rincian disimpan sekitar 13 bulan.</p>
    </>
  );
}
