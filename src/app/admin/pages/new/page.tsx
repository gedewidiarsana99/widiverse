import { requireAdmin } from "@/lib/rbac";
import { getPublicBaseUrl } from "@/lib/site-url";
import { listPagesAdmin } from "@/modules/content/queries";
import { PageEditor } from "../page-editor";

export const metadata = { title: "Halaman Baru" };

export default async function NewPage() {
  const ctx = await requireAdmin("pages.manage");
  const parents = await listPagesAdmin(ctx.site.id);
  return (
    <PageEditor
      initial={{ title: "", slug: "", content: "", status: "draft", template: "default", parentId: null, menuOrder: 0, publishedAt: null, seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false } }}
      featuredImage={null}
      parents={parents}
      revisions={[]}
      siteUrl={await getPublicBaseUrl(ctx.site.id)}
    />
  );
}
