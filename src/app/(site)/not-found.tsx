import { getPublicSite } from "@/lib/tenant";
import { getSiteContext } from "@/modules/public/queries";
import { getThemeModule } from "@/themes/registry";

export default async function SiteNotFound() {
  const site = await getPublicSite();
  if (!site) return <p className="p-10 text-center">Halaman tidak ditemukan.</p>;
  const ctx = await getSiteContext(site);
  return getThemeModule(ctx.codeTheme).NotFound({ site: ctx });
}
