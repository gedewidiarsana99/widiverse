import Link from "next/link";
import { and, count, desc, eq, gte, inArray, ne, sql, sum } from "drizzle-orm";
import { format, subDays } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { Eye, FileText, MessageSquare, StickyNote, Users, Plus, Image as ImageIcon, Palette, Settings as Cog } from "lucide-react";
import { db } from "@/db";
import { activityLogs, comments, pages, posts, siteStatsDaily, users } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/status-badge";
import { PublishChart, TrafficChart } from "./dashboard-charts";
import { QuickDraft } from "./quick-draft";
import { adminUrl } from "@/lib/admin-path";

export const metadata = { title: "Dashboard" };

function Stat({ label, value, icon, hint }: { label: string; value: number | string; icon: React.ReactNode; hint?: string }) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">{typeof value === "number" ? value.toLocaleString("id-ID") : value}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <div className="rounded-lg bg-primary/10 p-2 text-primary [&_svg]:size-5">{icon}</div>
      </CardContent>
    </Card>
  );
}

export default async function Dashboard() {
  const ctx = await requireAdmin("dashboard.view");
  const siteId = ctx.site.id;
  const since30 = format(subDays(new Date(), 29), "yyyy-MM-dd");
  const since14 = format(subDays(new Date(), 13), "yyyy-MM-dd");

  const [[postCount], [pageCount], [traffic], [pendingCount], latest, popular, drafts, activity, daily, monthly] = await Promise.all([
    db.select({ n: count() }).from(posts).where(and(eq(posts.siteId, siteId), eq(posts.status, "published"))),
    db.select({ n: count() }).from(pages).where(and(eq(pages.siteId, siteId), eq(pages.status, "published"))),
    db.select({ views: sum(siteStatsDaily.views), visitors: sum(siteStatsDaily.visitors) }).from(siteStatsDaily).where(and(eq(siteStatsDaily.siteId, siteId), gte(siteStatsDaily.day, since30))),
    db.select({ n: count() }).from(comments).where(and(eq(comments.siteId, siteId), eq(comments.status, "pending"))),
    db.select({ id: posts.id, title: posts.title, publishedAt: posts.publishedAt, status: posts.status }).from(posts).where(and(eq(posts.siteId, siteId), inArray(posts.status, ["published", "scheduled"]))).orderBy(desc(posts.publishedAt)).limit(5),
    db.select({ id: posts.id, title: posts.title, viewCount: posts.viewCount }).from(posts).where(and(eq(posts.siteId, siteId), eq(posts.status, "published"))).orderBy(desc(posts.viewCount)).limit(5),
    db.select({ id: posts.id, title: posts.title, updatedAt: posts.updatedAt, status: posts.status }).from(posts).where(and(eq(posts.siteId, siteId), inArray(posts.status, ["draft", "pending"]), ctx.can("posts.edit_any") ? undefined : eq(posts.authorId, ctx.user.id))).orderBy(desc(posts.updatedAt)).limit(5),
    db.select({ id: activityLogs.id, summary: activityLogs.summary, action: activityLogs.action, createdAt: activityLogs.createdAt, userName: users.name }).from(activityLogs).leftJoin(users, eq(users.id, activityLogs.userId)).where(eq(activityLogs.siteId, siteId)).orderBy(desc(activityLogs.createdAt)).limit(8),
    db.select().from(siteStatsDaily).where(and(eq(siteStatsDaily.siteId, siteId), gte(siteStatsDaily.day, since14))).orderBy(siteStatsDaily.day),
    db.select({ month: sql<string>`to_char(date_trunc('month', ${posts.publishedAt}), 'YYYY-MM')`, total: count() }).from(posts)
      .where(and(eq(posts.siteId, siteId), eq(posts.status, "published"), gte(posts.publishedAt, subDays(new Date(), 180)), ne(posts.status, "trash")))
      .groupBy(sql`1`).orderBy(sql`1`),
  ]);

  const dailyMap = new Map(daily.map((d) => [d.day, d]));
  const trafficData = Array.from({ length: 14 }, (_, i) => {
    const d = format(subDays(new Date(), 13 - i), "yyyy-MM-dd");
    const row = dailyMap.get(d);
    return { day: format(new Date(d), "d MMM", { locale: localeId }), views: row?.views ?? 0, visitors: row?.visitors ?? 0 };
  });
  const monthMap = new Map(monthly.map((m) => [m.month, m.total]));
  const publishData = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i));
    return { month: format(d, "MMM", { locale: localeId }), total: monthMap.get(format(d, "yyyy-MM")) ?? 0 };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Selamat datang, {ctx.user.name.split(" ")[0]} 👋</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ringkasan aktivitas {ctx.site.name}.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Artikel terbit" value={postCount.n} icon={<FileText />} />
        <Stat label="Halaman" value={pageCount.n} icon={<StickyNote />} />
        <Stat label="Pengunjung (30 hari)" value={Number(traffic.visitors ?? 0)} icon={<Users />} hint={`${Number(traffic.views ?? 0).toLocaleString("id-ID")} tayangan`} />
        <Stat label="Komentar menunggu" value={pendingCount.n} icon={<MessageSquare />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Lalu lintas 14 hari terakhir</CardTitle>{ctx.can("analytics.view") && <Link href={adminUrl("/admin/analytics")} className="text-xs text-primary hover:underline">Lihat statistik lengkap →</Link>}</CardHeader><CardContent><TrafficChart data={trafficData} /></CardContent></Card>
        <Card><CardHeader><CardTitle>Publikasi 6 bulan terakhir</CardTitle></CardHeader><CardContent><PublishChart data={publishData} /></CardContent></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Artikel terbaru</CardTitle><Link href={adminUrl("/admin/posts")} className="text-xs text-primary hover:underline">Semua</Link></CardHeader>
          {latest.length ? (
            <ul className="divide-y">{latest.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                <Link href={adminUrl(`/admin/posts/${p.id}`)} className="truncate hover:text-primary">{p.title}</Link>
                <span className="shrink-0 text-xs text-muted-foreground">{p.status === "scheduled" ? <StatusBadge status="scheduled" /> : p.publishedAt && format(p.publishedAt, "d MMM", { locale: localeId })}</span>
              </li>))}</ul>
          ) : <EmptyState title="Belum ada artikel" />}
        </Card>
        <Card>
          <CardHeader><CardTitle>Paling populer</CardTitle></CardHeader>
          {popular.length ? (
            <ul className="divide-y">{popular.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                <span className="w-4 text-xs font-semibold text-muted-foreground">{i + 1}</span>
                <Link href={adminUrl(`/admin/posts/${p.id}`)} className="flex-1 truncate hover:text-primary">{p.title}</Link>
                <span className="flex items-center gap-1 text-xs text-muted-foreground"><Eye className="size-3" />{p.viewCount}</span>
              </li>))}</ul>
          ) : <EmptyState title="Belum ada data" />}
        </Card>
        <Card>
          <CardHeader><CardTitle>Draf</CardTitle></CardHeader>
          {drafts.length ? (
            <ul className="divide-y">{drafts.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                <Link href={adminUrl(`/admin/posts/${p.id}`)} className="truncate hover:text-primary">{p.title}</Link>
                <StatusBadge status={p.status} />
              </li>))}</ul>
          ) : <EmptyState title="Tidak ada draf" />}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Aktivitas pengguna</CardTitle>{ctx.can("settings.manage") && <Link href={adminUrl("/admin/activity")} className="text-xs text-primary hover:underline">Semua</Link>}</CardHeader>
          {activity.length ? (
            <ul className="divide-y">{activity.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{(a.userName ?? "?").slice(0, 1)}</span>
                <span className="flex-1"><span className="font-medium">{a.userName ?? "Sistem"}</span> <span className="text-muted-foreground">{a.summary ?? a.action}</span></span>
                <span className="shrink-0 text-xs text-muted-foreground">{format(a.createdAt, "d MMM HH:mm", { locale: localeId })}</span>
              </li>))}</ul>
          ) : <EmptyState title="Belum ada aktivitas" />}
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Aksi cepat</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-2 gap-2">
              {ctx.can("posts.create") && <Button asChild variant="outline" size="sm"><Link href={adminUrl("/admin/posts/new")}><Plus /> Artikel</Link></Button>}
              {ctx.can("pages.manage") && <Button asChild variant="outline" size="sm"><Link href={adminUrl("/admin/pages/new")}><Plus /> Halaman</Link></Button>}
              {ctx.can("media.upload") && <Button asChild variant="outline" size="sm"><Link href={adminUrl("/admin/media")}><ImageIcon /> Media</Link></Button>}
              {ctx.can("themes.manage") && <Button asChild variant="outline" size="sm"><Link href={adminUrl("/admin/appearance/customize")}><Palette /> Tampilan</Link></Button>}
              {ctx.can("settings.manage") && <Button asChild variant="outline" size="sm" className="col-span-2"><Link href={adminUrl("/admin/settings")}><Cog /> Pengaturan</Link></Button>}
            </CardContent>
          </Card>
          {ctx.can("posts.create") && <Card><CardHeader><CardTitle>Draf cepat</CardTitle></CardHeader><CardContent><QuickDraft /></CardContent></Card>}
        </div>
      </div>
    </div>
  );
}
