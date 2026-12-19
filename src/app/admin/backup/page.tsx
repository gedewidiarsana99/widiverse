import { and, count, eq, inArray } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { db } from "@/db";
import { comments, media, pages, posts, categories, tags, roles, siteMembers, users } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { listSavedBackups } from "@/modules/backup/service";
import { BackupManager } from "./backup-manager";
import { BloggerImport } from "./blogger-import";

export const metadata = { title: "Backup & Restore" };

export default async function BackupPage() {
  const ctx = await requireAdmin("settings.manage");
  if (!(ctx.user.isSuperAdmin || ctx.role.level >= 80)) forbidden();
  const n = async (t: typeof posts | typeof pages | typeof media | typeof comments | typeof categories | typeof tags) =>
    (await db.select({ c: count() }).from(t).where(eq(t.siteId, ctx.site.id)))[0].c;
  const [p, pg, m, c, cat, tg, saved, authors] = await Promise.all([
    n(posts), n(pages), n(media), n(comments), n(categories), n(tags), listSavedBackups(ctx.site.id),
    db.select({ id: users.id, name: users.name }).from(siteMembers).innerJoin(users, eq(users.id, siteMembers.userId)).innerJoin(roles, eq(roles.id, siteMembers.roleId))
      .where(and(eq(siteMembers.siteId, ctx.site.id), inArray(roles.key, ["super_admin", "administrator", "editor", "author"]))).orderBy(users.name),
  ]);
  return (
    <>
      <PageHeader title="Backup & Restore" description="Cadangkan seluruh isi website ke satu file, pulihkan kapan saja (termasuk ke server lain), atau impor dari Blogger." />
      <BackupManager
        siteName={ctx.site.name}
        stats={[["Artikel", p], ["Halaman", pg], ["Media", m], ["Komentar", c], ["Kategori", cat], ["Tag", tg]]}
        saved={saved.map((s) => ({ name: s.name, size: s.size, createdAt: s.createdAt.toISOString() }))}
      >
        <BloggerImport authors={authors.length ? authors : [{ id: ctx.user.id, name: ctx.user.name }]} currentUserId={ctx.user.id} />
      </BackupManager>
    </>
  );
}
