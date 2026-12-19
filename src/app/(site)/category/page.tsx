import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getCategoriesIndex, getSiteContext } from "@/modules/public/queries";
import { buildMetadata } from "@/modules/seo/metadata";
import { getThemeModule } from "@/themes/registry";
import { CategoriesIndex } from "@/themes/shared/templates";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSite();
  if (!site) return {};
  return buildMetadata({ site, title: "Kategori", description: "Semua kategori artikel", path: "/category" });
}

export default async function CategoryIndexPage() {
  const site = await getPublicSite();
  if (!site) notFound();
  const [ctx, cats] = await Promise.all([getSiteContext(site), getCategoriesIndex(site.id)]);
  const theme = getThemeModule(ctx.codeTheme);
  const props = { site: ctx, categories: cats, breadcrumbs: [{ label: "Beranda", href: "/" }, { label: "Kategori" }] };
  return theme.Categories ? theme.Categories(props) : <CategoriesIndex {...props} />;
}
