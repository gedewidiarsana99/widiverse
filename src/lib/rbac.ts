/**
 * Request-scoped admin context: current user, active website (tenant), role
 * and permission set. Every admin page and server action goes through here.
 */
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect, forbidden, notFound } from "next/navigation";
import { isLoginHidden } from "@/lib/admin-path";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { permissions, rolePermissions, roles, siteMembers, sites, users } from "@/db/schema";
import type { Permission, RoleKey } from "./permissions";

export const ADMIN_SITE_COOKIE = "cms_admin_site";

export type AdminContext = {
  user: { id: string; name: string; email: string; username: string; avatarUrl: string | null; isSuperAdmin: boolean };
  site: { id: string; name: string; slug: string; themeKey: string };
  role: { key: RoleKey; name: string; level: number };
  permissions: Set<Permission>;
  can: (p: Permission) => boolean;
};

const rolePerms = cache(async (roleId: number) => {
  const rows = await db
    .select({ key: permissions.key })
    .from(rolePermissions)
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(eq(rolePermissions.roleId, roleId));
  return new Set(rows.map((r) => r.key as Permission));
});

export const getAdminContext = cache(async (): Promise<AdminContext | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  const [user] = await db.select().from(users).where(and(eq(users.id, session.user.id), isNull(users.deletedAt))).limit(1);
  if (!user) return null;

  const wanted = (await cookies()).get(ADMIN_SITE_COOKIE)?.value;
  const memberships = await db
    .select({ site: sites, role: roles })
    .from(siteMembers)
    .innerJoin(sites, eq(sites.id, siteMembers.siteId))
    .innerJoin(roles, eq(roles.id, siteMembers.roleId))
    .where(and(eq(siteMembers.userId, user.id), isNull(sites.deletedAt)))
    .orderBy(asc(sites.createdAt));

  let site: typeof sites.$inferSelect | undefined;
  let role: typeof roles.$inferSelect | undefined;
  const m = memberships.find((x) => x.site.id === wanted) ?? memberships.find((x) => x.site.isDefault) ?? memberships[0];
  if (m) ({ site, role } = m);

  // Super admins can enter any site, acting as super_admin there.
  if (user.isSuperAdmin) {
    const [superRole] = await db.select().from(roles).where(eq(roles.key, "super_admin"));
    if (wanted && wanted !== site?.id) {
      const [s] = await db.select().from(sites).where(and(eq(sites.id, wanted), isNull(sites.deletedAt)));
      if (s) site = s;
    }
    if (!site) [site] = await db.select().from(sites).where(isNull(sites.deletedAt)).orderBy(asc(sites.createdAt)).limit(1);
    role = superRole;
  }
  if (!site || !role) return null;

  const perms = await rolePerms(role.id);
  return {
    user: { id: user.id, name: user.name, email: user.email, username: user.username, avatarUrl: user.avatarUrl, isSuperAdmin: user.isSuperAdmin },
    site: { id: site.id, name: site.name, slug: site.slug, themeKey: site.themeKey },
    role: { key: role.key as RoleKey, name: role.name, level: role.level },
    permissions: perms,
    can: (p) => perms.has(p),
  };
});

/**
 * Not signed in: go to the login page, or, when the login address is hidden
 * (ADMIN_LOGIN_PATH), answer 404 so the secret address is never revealed.
 */
export function sendToLogin(callbackUrl?: string): never {
  if (isLoginHidden()) notFound();
  redirect(callbackUrl ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/login");
}

/** For admin pages: sends guests to login (or 404), renders 403 when lacking a permission. */
export async function requireAdmin(permission?: Permission): Promise<AdminContext> {
  const ctx = await getAdminContext();
  if (!ctx) sendToLogin();
  if (permission && !ctx.can(permission)) forbidden();
  return ctx;
}

export class PermissionError extends Error {}

/** For server actions / route handlers: throws instead of redirecting. */
export async function assertPermission(permission?: Permission): Promise<AdminContext> {
  const ctx = await getAdminContext();
  if (!ctx) throw new PermissionError("Sesi berakhir, silakan login kembali.");
  if (permission && !ctx.can(permission)) throw new PermissionError("Anda tidak memiliki izin untuk tindakan ini.");
  return ctx;
}
