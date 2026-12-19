import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { categories, menuItems, menus, pages } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { MenuEditor } from "./menu-editor";

export const metadata = { title: "Menu" };

export default async function MenusPage({ searchParams }: { searchParams: Promise<{ menu?: string }> }) {
  const ctx = await requireAdmin("appearance.manage");
  const { menu: menuId } = await searchParams;
  const all = await db.select().from(menus).where(eq(menus.siteId, ctx.site.id)).orderBy(asc(menus.createdAt));
  const current = all.find((m) => m.id === menuId) ?? all[0] ?? null;
  const items = current ? await db.select().from(menuItems).where(eq(menuItems.menuId, current.id)).orderBy(asc(menuItems.sortOrder)) : [];
  const [pageList, catList] = await Promise.all([
    db.select({ title: pages.title, slug: pages.slug }).from(pages).where(and(eq(pages.siteId, ctx.site.id), inArray(pages.status, ["published"]))).orderBy(asc(pages.title)),
    db.select({ name: categories.name, slug: categories.slug }).from(categories).where(eq(categories.siteId, ctx.site.id)).orderBy(asc(categories.name)),
  ]);
  return (
    <>
      <PageHeader title="Menu" description="Susun menu header & footer dengan drag-and-drop." />
      <MenuEditor
        key={current?.id ?? "none"}
        menus={all.map((m) => ({ id: m.id, name: m.name, location: m.location }))}
        current={current ? { id: current.id, name: current.name, location: current.location } : null}
        initialItems={items.map((i) => ({ id: i.id, parentId: i.parentId, label: i.label, url: i.url, openInNewTab: i.openInNewTab }))}
        pages={pageList}
        categories={catList}
      />
    </>
  );
}
