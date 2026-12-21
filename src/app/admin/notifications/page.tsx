import Link from "next/link";
import { and, count, desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { adminUrl } from "@/lib/admin-path";
import { PageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { MarkAllRead } from "./mark-all-read";

export const metadata = { title: "Notifikasi" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const ctx = await requireAdmin();
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const per = 30;
  const where = and(eq(notifications.userId, ctx.user.id), or(eq(notifications.siteId, ctx.site.id), isNull(notifications.siteId)));
  const [rows, [{ total }], [{ unread }], settings] = await Promise.all([
    db.select().from(notifications).where(where).orderBy(desc(notifications.createdAt)).limit(per).offset((page - 1) * per),
    db.select({ total: count() }).from(notifications).where(where),
    db.select({ unread: count() }).from(notifications).where(and(where, isNull(notifications.readAt))),
    getSettings(ctx.site.id),
  ]);
  const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: settings.general.timezone });
  return (
    <>
      <PageHeader
        title="Notifikasi"
        description="Disimpan 90 hari. Atur email notifikasi di Profil → Keamanan."
        actions={<>
          {unread > 0 && <MarkAllRead />}
          <Button asChild variant="outline" size="sm"><Link href={adminUrl("/admin/profile/security")}>Atur email</Link></Button>
        </>}
      />
      <Card>
        {rows.length === 0 ? <EmptyState title="Belum ada notifikasi" /> : (
          <ul className="divide-y">
            {rows.map((n) => (
              <li key={n.id} className={cn("flex flex-wrap items-start justify-between gap-3 px-4 py-3", !n.readAt && "bg-primary/5")}>
                <div className="min-w-0">
                  <p className={cn("text-sm", !n.readAt && "font-semibold")}>{n.url ? <Link className="hover:underline" href={adminUrl(n.url)}>{n.title}</Link> : n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                </div>
                <time className="shrink-0 text-xs text-muted-foreground">{fmt.format(n.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / per))} basePath={adminUrl("/admin/notifications")} params={{}} />
      </Card>
    </>
  );
}
