/**
 * Creates in-app notifications (bell in the admin topbar) and, depending on each
 * recipient's preferences, an email. Never throws: a failed notification must not
 * break the action that caused it. Call it inside `after()` where possible.
 */
import "server-only";
import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { notifications, permissions, rolePermissions, siteMembers, users } from "@/db/schema";
import type { Permission } from "@/lib/permissions";
import { emailWanted, type NotifyCategory } from "./types";

type Target = { userIds: string[] } | { permission: Permission };

export type NotifyInput = {
  siteId: string | null;
  /** Site used for the email (SMTP settings, site name, links). Defaults to siteId. */
  mailSiteId?: string | null;
  to: Target;
  category: NotifyCategory;
  type: string;
  title: string;
  body?: string;
  /** Internal admin path such as "/admin/messages"; wrapped with adminUrl() for links. */
  url?: string;
  /** Users who must not receive it (e.g. whoever triggered it). */
  exclude?: string[];
  /** Send emails (subject to user prefs). Default true. */
  email?: boolean;
};

async function recipients(siteId: string | null, to: Target): Promise<string[]> {
  if ("userIds" in to) return [...new Set(to.userIds)];
  if (!siteId) return [];
  const rows = await db
    .selectDistinct({ id: siteMembers.userId })
    .from(siteMembers)
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, siteMembers.roleId))
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(and(eq(siteMembers.siteId, siteId), eq(permissions.key, to.permission)));
  return rows.map((r) => r.id);
}

export async function notify(n: NotifyInput): Promise<void> {
  try {
    const ids = (await recipients(n.siteId, n.to)).filter((id) => !n.exclude?.includes(id));
    if (!ids.length) return;
    const people = await db
      .select({ id: users.id, email: users.email, name: users.name, prefs: users.notifyPrefs })
      .from(users)
      .where(and(inArray(users.id, ids), isNull(users.deletedAt)));
    if (!people.length) return;

    await db.insert(notifications).values(people.map((p) => ({ siteId: n.siteId, userId: p.id, type: n.type, title: n.title.slice(0, 300), body: n.body?.slice(0, 2000), url: n.url })));
    // Housekeeping: keep 90 days.
    if (Math.random() < 0.02) await db.delete(notifications).where(lt(notifications.createdAt, new Date(Date.now() - 90 * 86400_000)));

    const mailSite = n.mailSiteId ?? n.siteId;
    if (n.email === false || !mailSite) return;
    const wanted = people.filter((p) => emailWanted(p.prefs, n.category));
    if (!wanted.length) return;
    const { mailConfigured, sendMail, emailTemplate } = await import("@/lib/mail");
    if (process.env.NODE_ENV === "production" && !(await mailConfigured(mailSite))) return;
    const { getSettings } = await import("@/lib/settings");
    const { getPublicBaseUrl } = await import("@/lib/site-url");
    const { adminUrl } = await import("@/lib/admin-path");
    const settings = await getSettings(mailSite);
    const base = await getPublicBaseUrl(mailSite);
    for (const p of wanted) {
      const { html, text } = emailTemplate({
        siteName: settings.general.siteName,
        heading: n.title,
        paragraphs: [`Halo ${p.name},`, ...(n.body ? [n.body] : [])],
        button: n.url ? { label: "Buka di dashboard", url: `${base}${adminUrl(n.url)}` } : undefined,
        footer: "Atur email notifikasi di Profil → Notifikasi.",
      });
      await sendMail(mailSite, { to: p.email, subject: n.title, text, html });
    }
  } catch (e) {
    console.error("[notify] gagal", e);
  }
}

/** Site used for account-level emails: the user's first site. */
export async function primarySiteOf(userId: string): Promise<string | null> {
  const [m] = await db.select({ siteId: siteMembers.siteId }).from(siteMembers).where(eq(siteMembers.userId, userId)).limit(1);
  if (m) return m.siteId;
  const { sites } = await import("@/db/schema");
  const [d] = await db.select({ id: sites.id }).from(sites).where(and(eq(sites.isDefault, true), isNull(sites.deletedAt))).limit(1);
  return d?.id ?? null;
}

/** Security notice to one user (in-app + email by preference). */
export async function notifySecurity(userId: string, type: string, title: string, body?: string) {
  const siteId = await primarySiteOf(userId);
  await notify({ siteId: null, mailSiteId: siteId, to: { userIds: [userId] }, category: "security", type, title, body, url: "/admin/profile/security" });
}
