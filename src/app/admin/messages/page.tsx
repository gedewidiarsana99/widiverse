import Link from "next/link";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { contactMessages } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { adminUrl } from "@/lib/admin-path";
import { PageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { MessagesList } from "./messages-list";

export const metadata = { title: "Pesan" };
const TABS = [["new", "Baru"], ["read", "Sudah dibaca"], ["archived", "Arsip"], ["spam", "Spam"]] as const;

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const ctx = await requireAdmin("messages.manage");
  const sp = await searchParams;
  const status = (TABS.find(([k]) => k === sp.status)?.[0] ?? "new") as (typeof TABS)[number][0];
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const per = 20;
  const where = and(eq(contactMessages.siteId, ctx.site.id), eq(contactMessages.status, status));
  const [rows, [{ total }], counts, settings] = await Promise.all([
    db.select().from(contactMessages).where(where).orderBy(desc(contactMessages.createdAt)).limit(per).offset((page - 1) * per),
    db.select({ total: count() }).from(contactMessages).where(where),
    db.select({ s: contactMessages.status, n: count() }).from(contactMessages).where(eq(contactMessages.siteId, ctx.site.id)).groupBy(contactMessages.status),
    getSettings(ctx.site.id),
  ]);
  const cmap = Object.fromEntries(counts.map((c) => [c.s, c.n]));
  const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: settings.general.timezone });
  return (
    <>
      <PageHeader title="Pesan" description="Pesan dari form kontak. Balas langsung lewat email pengirim." />
      <div className="mb-4 flex flex-wrap gap-1 text-sm">
        {TABS.map(([k, l]) => (
          <Link key={k} href={adminUrl(`/admin/messages?status=${k}`)} className={cn("rounded-lg px-3 py-1.5", status === k ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>
            {l} <span className="opacity-60">({cmap[k] ?? 0})</span>
          </Link>
        ))}
      </div>
      {!settings.contact.enabled && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">Form kontak sedang dimatikan di Pengaturan → Form Kontak.</p>}
      <Card>
        <MessagesList status={status} rows={rows.map((r) => ({ id: r.id, name: r.name, email: r.email, subject: r.subject, message: r.message, ip: r.ip, at: fmt.format(r.createdAt) }))} siteName={settings.general.siteName} />
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / per))} basePath={adminUrl("/admin/messages")} params={{ status }} />
      </Card>
    </>
  );
}
