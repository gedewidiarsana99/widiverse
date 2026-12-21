import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/rbac";
import { getPublicBaseUrl } from "@/lib/site-url";
import { getPageForEdit, listPagesAdmin } from "@/modules/content/queries";
import { translationPanelData } from "@/modules/content/translations";
import { PageEditor } from "../page-editor";

export const metadata = { title: "Edit Halaman" };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin("pages.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getPageForEdit(ctx.site.id, id);
  if (!data) notFound();
  const p = data.page;
  return (
    <PageEditor
      key={p.id}
      initial={{ id: p.id, title: p.title, slug: p.slug, content: p.content, status: p.status === "trash" ? "draft" : p.status, template: p.template as "default", parentId: p.parentId, menuOrder: p.menuOrder, publishedAt: p.publishedAt?.toISOString() ?? null, language: p.language, seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, ...p.seo } }}
      featuredImage={data.featuredImage}
      parents={await listPagesAdmin(ctx.site.id)}
      revisions={data.revisions}
      siteUrl={await getPublicBaseUrl(ctx.site.id)}
      translations={await translationPanelData("page", ctx.site.id, p.id, p.translationGroup)}
    />
  );
}
