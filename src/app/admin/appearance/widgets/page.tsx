import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { reusableBlocks, widgets } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { WidgetEditor } from "./widget-editor";

export const metadata = { title: "Widget" };

export default async function WidgetsPage() {
  const ctx = await requireAdmin("appearance.manage");
  const load = (area: string) => db.select().from(widgets).where(and(eq(widgets.siteId, ctx.site.id), eq(widgets.area, area))).orderBy(asc(widgets.sortOrder));
  const [sidebar, footer, blocks] = await Promise.all([
    load("sidebar"), load("footer"),
    db.select({ id: reusableBlocks.id, name: reusableBlocks.name }).from(reusableBlocks).where(eq(reusableBlocks.siteId, ctx.site.id)).orderBy(asc(reusableBlocks.name)),
  ]);
  const map = (rows: typeof sidebar) => rows.map((w) => ({ id: w.id, type: w.type, title: w.title ?? "", isActive: w.isActive, settings: w.settings as { count?: number; html?: string; blockId?: string } }));
  return (
    <>
      <PageHeader title="Widget" description="Atur widget sidebar dan footer. Seret untuk mengubah urutan." />
      <div className="grid gap-6 lg:grid-cols-2">
        <WidgetEditor area="sidebar" title="Sidebar" initial={map(sidebar)} canHtml={ctx.can("code.inject")} blocks={blocks} />
        <WidgetEditor area="footer" title="Footer" initial={map(footer)} canHtml={ctx.can("code.inject")} blocks={blocks} />
      </div>
    </>
  );
}
