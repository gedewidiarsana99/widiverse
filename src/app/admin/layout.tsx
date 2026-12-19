import type { Metadata } from "next";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { comments, siteMembers, sites } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { AdminSidebar } from "@/components/admin/sidebar";
import { AdminTopbar } from "@/components/admin/topbar";
import { ADMIN_NAV } from "@/components/admin/nav-config";
import { count } from "drizzle-orm";
import { adminBaseScript, adminUrl } from "@/lib/admin-path";

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s · Admin" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAdmin();

  const nav = ADMIN_NAV.map((g) => ({
    ...g,
    items: g.items
      .filter((i) => !i.permission || ctx.can(i.permission))
      .map((i) => ({
        ...i,
        href: adminUrl(i.href),
        children: i.children?.filter((c) => !c.permission || ctx.can(c.permission)).map((c) => ({ ...c, href: adminUrl(c.href) })),
      })),
  })).filter((g) => g.items.length);

  const siteList = ctx.user.isSuperAdmin
    ? await db.select({ id: sites.id, name: sites.name }).from(sites).where(isNull(sites.deletedAt)).orderBy(asc(sites.createdAt))
    : await db
        .select({ id: sites.id, name: sites.name })
        .from(siteMembers)
        .innerJoin(sites, eq(sites.id, siteMembers.siteId))
        .where(and(eq(siteMembers.userId, ctx.user.id), isNull(sites.deletedAt)));

  const [{ pending }] = ctx.can("comments.moderate")
    ? await db.select({ pending: count() }).from(comments).where(and(eq(comments.siteId, ctx.site.id), eq(comments.status, "pending")))
    : [{ pending: 0 }];

  return (
    <div className="min-h-screen bg-surface/40">
      <script dangerouslySetInnerHTML={{ __html: adminBaseScript() }} />
      <AdminSidebar nav={nav} siteName={ctx.site.name} pendingComments={pending} />
      <div className="lg:pl-60">
        <AdminTopbar
          user={{ name: ctx.user.name, email: ctx.user.email, avatarUrl: ctx.user.avatarUrl }}
          role={ctx.role.name}
          sites={siteList}
          currentSiteId={ctx.site.id}
          canCreatePost={ctx.can("posts.create")}
        />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
