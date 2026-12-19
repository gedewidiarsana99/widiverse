import { requireAdmin } from "@/lib/rbac";
import { listCategoriesTree } from "@/modules/content/queries";
import { deleteCategoryAction, saveCategoryAction } from "@/modules/taxonomy/actions";
import { PageHeader } from "@/components/admin/page-header";
import { TermManager } from "./term-manager";

export const metadata = { title: "Kategori" };

export default async function CategoriesPage() {
  const ctx = await requireAdmin("taxonomy.manage");
  const terms = await listCategoriesTree(ctx.site.id);
  return (
    <>
      <PageHeader title="Kategori" description="Kategori hierarkis untuk mengelompokkan artikel." />
      <TermManager kind="category" terms={terms} save={saveCategoryAction} remove={deleteCategoryAction} />
    </>
  );
}
