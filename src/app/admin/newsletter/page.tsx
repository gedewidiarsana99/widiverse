import Link from "next/link";
import { and, count, desc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { newsletterCampaigns, posts, subscribers } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { adminUrl } from "@/lib/admin-path";
import { getSettings } from "@/lib/settings";
import { mailConfigured } from "@/lib/mail";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Card, CardContent } from "@/components/ui/card";
import { isRunning } from "@/modules/newsletter/service";
import { CampaignComposer, CampaignList, ImportSubscribers, NewsletterSettingsForm, SubscribersTable } from "./newsletter-client";

export const metadata = { title: "Newsletter" };

const TABS = [["campaigns", "Kampanye"], ["subscribers", "Pelanggan"], ["settings", "Pengaturan"]] as const;

export default async function NewsletterAdmin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireAdmin("newsletter.manage");
  const sp = await searchParams;
  const tab = sp.tab === "subscribers" || sp.tab === "settings" || sp.tab === "compose" ? sp.tab : "campaigns";
  const siteId = ctx.site.id;
  const [settings, counts, smtp] = await Promise.all([
    getSettings(siteId),
    db.select({ status: subscribers.status, n: count() }).from(subscribers).where(eq(subscribers.siteId, siteId)).groupBy(subscribers.status),
    mailConfigured(siteId),
  ]);
  const n = Object.fromEntries(counts.map((c) => [c.status, c.n])) as Record<string, number>;
  const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: settings.general.timezone });

  let body: React.ReactNode = null;
  if (tab === "campaigns") {
    const rows = await db.select().from(newsletterCampaigns).where(eq(newsletterCampaigns.siteId, siteId)).orderBy(desc(newsletterCampaigns.createdAt)).limit(100);
    body = <CampaignList rows={rows.map((c) => ({ id: c.id, subject: c.subject, status: c.status, total: c.total, sent: c.sent, failed: c.failed, running: isRunning(c.id), date: fmt.format(c.finishedAt ?? c.startedAt ?? c.createdAt), fromPost: !!c.postId }))} />;
  } else if (tab === "compose") {
    const id = sp.id && /^[0-9a-f-]{36}$/i.test(sp.id) ? sp.id : null;
    const [c] = id ? await db.select().from(newsletterCampaigns).where(and(eq(newsletterCampaigns.id, id), eq(newsletterCampaigns.siteId, siteId))) : [];
    const recent = await db.select({ id: posts.id, title: posts.title }).from(posts).where(and(eq(posts.siteId, siteId), eq(posts.status, "published"))).orderBy(desc(posts.publishedAt)).limit(30);
    body = <CampaignComposer key={c?.id ?? "new"} initial={c && c.status === "draft" ? { id: c.id, subject: c.subject, content: c.content } : null} active={n.active ?? 0} posts={recent} />;
  } else if (tab === "subscribers") {
    const page = Math.max(1, Number(sp.page ?? 1) || 1);
    const status = sp.status && ["active", "pending", "unsubscribed"].includes(sp.status) ? sp.status : null;
    const where = and(eq(subscribers.siteId, siteId), status ? eq(subscribers.status, status) : undefined, sp.q ? ilike(subscribers.email, `%${sp.q.replace(/[%_]/g, "")}%`) : undefined);
    const [rows, [{ total }]] = await Promise.all([
      db.select().from(subscribers).where(where).orderBy(desc(subscribers.createdAt)).limit(50).offset((page - 1) * 50),
      db.select({ total: count() }).from(subscribers).where(where),
    ]);
    body = (
      <div className="space-y-4">
        <Card>
          <form className="flex flex-wrap gap-2 border-b p-3" action={adminUrl("/admin/newsletter")}>
            <input type="hidden" name="tab" value="subscribers" />
            <input name="q" defaultValue={sp.q} placeholder="Cari email…" className="h-9 min-w-48 flex-1 rounded-lg border bg-background px-3 text-sm" />
            <select name="status" defaultValue={status ?? ""} className="h-9 rounded-lg border bg-background px-2 text-sm">
              <option value="">Semua status</option><option value="active">Aktif</option><option value="pending">Menunggu konfirmasi</option><option value="unsubscribed">Berhenti</option>
            </select>
            <button className="h-9 rounded-lg border px-3 text-sm">Cari</button>
            {/* A file download from a route handler, not a page: a plain link is right here. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/api/newsletter/export" download className="flex h-9 items-center rounded-lg border px-3 text-sm">Ekspor CSV</a>
          </form>
          <SubscribersTable rows={rows.map((r) => ({ id: r.id, email: r.email, status: r.status, date: fmt.format(r.createdAt) }))} />
          <Pagination page={page} pages={Math.max(1, Math.ceil(total / 50))} basePath={adminUrl("/admin/newsletter")} params={{ tab: "subscribers", q: sp.q, status: status ?? undefined }} />
        </Card>
        <ImportSubscribers />
      </div>
    );
  } else {
    body = <NewsletterSettingsForm initial={settings.newsletter} />;
  }

  return (
    <>
      <PageHeader title="Newsletter" description="Kirim artikel terbaru dan kabar lain ke email pelanggan, lewat SMTP situs ini." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[["Aktif", n.active ?? 0], ["Menunggu konfirmasi", n.pending ?? 0], ["Berhenti", n.unsubscribed ?? 0]].map(([l, v]) => (
          <Card key={l}><CardContent><p className="text-sm text-muted-foreground">{l}</p><p className="text-2xl font-bold">{Number(v).toLocaleString("id-ID")}</p></CardContent></Card>
        ))}
      </div>
      {!settings.newsletter.enabled && <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">Newsletter belum aktif: form berlangganan belum tampil di situs. Nyalakan di tab Pengaturan.</p>}
      {!smtp && <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">SMTP belum disetel, jadi email belum bisa terkirim. Isi di Pengaturan → SMTP.</p>}
      <div className="mb-4 flex flex-wrap gap-1 text-sm">
        {TABS.map(([k, l]) => (
          <Link key={k} href={adminUrl(`/admin/newsletter?tab=${k}`)} className={cn("rounded-lg px-3 py-1.5", (tab === k || (tab === "compose" && k === "campaigns")) ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>{l}</Link>
        ))}
      </div>
      {body}
    </>
  );
}
