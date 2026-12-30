import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { roles, siteMembers, users } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { ROLES } from "@/lib/permissions";
import { PageHeader } from "@/components/admin/page-header";
import { UsersManager } from "./users-manager";

export const metadata = { title: "Pengguna" };

export default async function UsersPage() {
  const ctx = await requireAdmin("users.manage");
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, username: users.username, bio: users.bio, avatarUrl: users.avatarUrl, lastLoginAt: users.lastLoginAt, twoFactor: sql<boolean>`${users.totpEnabledAt} is not null`, lockedUntil: users.lockedUntil, roleKey: roles.key, roleName: roles.name, roleLevel: roles.level, posts: sql<number>`(select count(*)::int from posts p where p.author_id = "users"."id" and p.site_id = ${ctx.site.id})` })
    .from(siteMembers)
    .innerJoin(users, eq(users.id, siteMembers.userId))
    .innerJoin(roles, eq(roles.id, siteMembers.roleId))
    .where(and(eq(siteMembers.siteId, ctx.site.id), isNull(users.deletedAt)))
    .orderBy(asc(users.name));
  const roleOptions = Object.entries(ROLES).filter(([, r]) => r.level <= ctx.role.level).map(([key, r]) => ({ key, name: r.name, description: r.description, permissions: r.permissions }));
  return (
    <>
      <PageHeader title="Pengguna & Role" description="Kelola anggota website dan hak aksesnya (RBAC)." />
      <UsersManager users={rows} roles={roleOptions} currentUserId={ctx.user.id} currentLevel={ctx.role.level} />
    </>
  );
}
