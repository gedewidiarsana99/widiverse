import { requireAdmin } from "@/lib/rbac";
import { getPublicBaseUrl } from "@/lib/site-url";
import { getPageForEdit, listPagesAdmin } from "@/modules/content/queries";
import { siteLanguages, translationPanelData } from "@/modules/content/translations";
import { PageEditor } from "../page-editor";

export const metadata = { title: "Halaman Baru" };

export default async function NewPage({ searchParams }: { searchParams: Promise<{ translate?: string }> }) {
  const ctx = await requireAdmin("pages.manage");
  const from = (await searchParams).translate;
  const source = from && /^[0-9a-f-]{36}$/i.test(from) ? await getPageForEdit(ctx.site.id, from) : null;
  const langs = await siteLanguages(ctx.site.id);
  const targetLang = source ? langs.all.find((l) => l !== (source.page.language || langs.main)) ?? null : null;
  const parents = await listPagesAdmin(ctx.site.id);
  return (
    <PageEditor
      initial={{
        title: source?.page.title ?? "", slug: "", content: source?.page.content ?? "", status: "draft", template: (source?.page.template as "default") ?? "default", parentId: null, menuOrder: 0, publishedAt: null,
        language: targetLang === langs.main ? null : targetLang, translationOf: source?.page.id, seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false } }}
      featuredImage={source?.featuredImage ?? null}
      parents={parents}
      revisions={[]}
      siteUrl={await getPublicBaseUrl(ctx.site.id)}
      translations={await translationPanelData("page", ctx.site.id, undefined, null)}
    />
  );
}
