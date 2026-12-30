import Link from "next/link";
import { and, desc, eq, like } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activityLogs, users } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { activeSessions, deviceLabel } from "@/lib/sessions";
import { adminUrl } from "@/lib/admin-path";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { NOTIFY_CATEGORIES, emailWanted, type NotifyCategory } from "@/modules/notifications/types";
import { SecurityPanel } from "./security-panel";

export const metadata = { title: "Keamanan" };

export default async function SecurityPage() {
  const ctx = await requireAdmin();
  const session = await auth();
  const [[u], sessions, history, settings] = await Promise.all([
    db.select().from(users).where(eq(users.id, ctx.user.id)),
    activeSessions(ctx.user.id),
    db
      .select({ id: activityLogs.id, action: activityLogs.action, summary: activityLogs.summary, meta: activityLogs.meta, createdAt: activityLogs.createdAt })
      .from(activityLogs)
      .where(and(eq(activityLogs.userId, ctx.user.id), like(activityLogs.action, "user.%")))
      .orderBy(desc(activityLogs.createdAt))
      .limit(15),
    getSettings(ctx.site.id),
  ]);
  const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: settings.general.timezone });
  return (
    <>
      <PageHeader
        title="Keamanan akun"
        description="Verifikasi dua langkah, perangkat yang sedang login, dan notifikasi."
        actions={<Button asChild variant="outline" size="sm"><Link href={adminUrl("/admin/profile")}>Kembali ke profil</Link></Button>}
      />
      <SecurityPanel
        twoFactor={{ enabled: !!u.totpEnabledAt, since: u.totpEnabledAt ? fmt.format(u.totpEnabledAt) : null, backupLeft: u.backupCodes.length }}
        sessions={sessions.map((s) => ({ id: s.id, device: deviceLabel(s.userAgent), ip: s.ip ?? "-", created: fmt.format(s.createdAt), lastSeen: fmt.format(s.lastSeenAt), current: s.id === session?.sid }))}
        history={history.map((h) => ({ id: h.id, summary: h.summary ?? h.action, ip: typeof h.meta?.ip === "string" ? h.meta.ip : "", at: fmt.format(h.createdAt) }))}
        prefs={Object.fromEntries((Object.keys(NOTIFY_CATEGORIES) as NotifyCategory[]).map((k) => [k, emailWanted(u.notifyPrefs, k)]))}
        categories={(Object.entries(NOTIFY_CATEGORIES) as [NotifyCategory, (typeof NOTIFY_CATEGORIES)[NotifyCategory]][]).map(([key, c]) => ({ key, label: c.label, hint: c.hint }))}
      />
    </>
  );
}
