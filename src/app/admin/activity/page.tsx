import { count, desc, eq } from "drizzle-orm";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { db } from "@/db";
import { activityLogs, users } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/admin/pagination";
import { adminUrl } from "@/lib/admin-path";

export const metadata = { title: "Log Aktivitas" };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const ctx = await requireAdmin("settings.manage");
  const page = Math.max(1, Number((await searchParams).page ?? 1));
  const per = 50;
  const [rows, [{ total }]] = await Promise.all([
    db.select({ a: activityLogs, userName: users.name }).from(activityLogs).leftJoin(users, eq(users.id, activityLogs.userId)).where(eq(activityLogs.siteId, ctx.site.id)).orderBy(desc(activityLogs.createdAt)).limit(per).offset((page - 1) * per),
    db.select({ total: count() }).from(activityLogs).where(eq(activityLogs.siteId, ctx.site.id)),
  ]);
  return (
    <>
      <PageHeader title="Log Aktivitas" description="Jejak audit semua perubahan di website ini." />
      <Card>
        {rows.length === 0 ? <EmptyState title="Belum ada aktivitas" /> : (
          <Table>
            <THead><tr><TH>Waktu</TH><TH>Pengguna</TH><TH>Aksi</TH><TH>Keterangan</TH></tr></THead>
            <TBody>{rows.map(({ a, userName }) => (
              <TR key={a.id}>
                <TD className="whitespace-nowrap text-xs text-muted-foreground">{format(a.createdAt, "d MMM yyyy HH:mm:ss", { locale: localeId })}</TD>
                <TD className="font-medium">{userName ?? "Sistem"}</TD>
                <TD><code className="rounded bg-muted px-1.5 py-0.5 text-xs">{a.action}</code></TD>
                <TD className="text-muted-foreground">{a.summary}</TD>
              </TR>))}
            </TBody>
          </Table>
        )}
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / per))} basePath={adminUrl("/admin/activity")} params={{}} />
      </Card>
    </>
  );
}
