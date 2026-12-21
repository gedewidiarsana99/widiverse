"use server";
import { revalidatePath } from "next/cache";
import { and, count, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { assertPermission } from "@/lib/rbac";

export type NotificationItem = { id: string; type: string; title: string; body: string | null; url: string | null; read: boolean; createdAt: string };

/** Notifications of the signed-in user for the active site, plus account-level ones (site_id null). */
async function scope() {
  const ctx = await assertPermission("dashboard.view");
  return { ctx, where: and(eq(notifications.userId, ctx.user.id), or(eq(notifications.siteId, ctx.site.id), isNull(notifications.siteId))) };
}

export async function unreadCountAction(): Promise<number> {
  try {
    const { where } = await scope();
    const [{ n }] = await db.select({ n: count() }).from(notifications).where(and(where, isNull(notifications.readAt)));
    return n;
  } catch {
    return 0;
  }
}

export async function latestNotificationsAction(): Promise<{ items: NotificationItem[]; unread: number }> {
  const { where } = await scope();
  const [rows, [{ n }]] = await Promise.all([
    db.select().from(notifications).where(where).orderBy(desc(notifications.createdAt)).limit(8),
    db.select({ n: count() }).from(notifications).where(and(where, isNull(notifications.readAt))),
  ]);
  return { items: rows.map((r) => ({ id: r.id, type: r.type, title: r.title, body: r.body, url: r.url, read: !!r.readAt, createdAt: r.createdAt.toISOString() })), unread: n };
}

/** Marks the given notifications (or all, without ids) as read. */
export async function markNotificationsReadAction(ids?: string[]): Promise<void> {
  const { where } = await scope();
  const list = ids ? z.array(z.uuid()).max(200).parse(ids) : null;
  await db.update(notifications).set({ readAt: new Date() }).where(and(where, isNull(notifications.readAt), list ? inArray(notifications.id, list) : undefined));
  revalidatePath("/admin/notifications");
}
