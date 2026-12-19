import { requireAdmin } from "@/lib/rbac";
import { getPublicSite } from "@/lib/tenant";
import { resolveTheme } from "@/modules/public/queries";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";
import { CustomizeForm } from "./customize-form";

export const metadata = { title: "Kustomisasi Tema" };

export default async function CustomizePage() {
  const ctx = await requireAdmin("themes.manage");
  const site = await getPublicSite();
  const theme = await resolveTheme({ ...(site!), id: ctx.site.id, themeKey: ctx.site.themeKey });
  const settings = await getSettings(ctx.site.id);
  return (
    <>
      <PageHeader title="Kustomisasi" description={`Tema aktif: ${ctx.site.themeKey}. Logo & favicon diatur di Pengaturan › Umum.`} />
      <CustomizeForm themeKey={ctx.site.themeKey} initial={theme.config} logoUrl={settings.general.logoUrl} />
    </>
  );
}
