import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";
import { PluginsManager } from "./plugins-manager";

export const metadata = { title: "Plugin" };

export default async function PluginsPage() {
  const ctx = await requireAdmin("settings.manage");
  const s = await getSettings(ctx.site.id);
  return (
    <>
      <PageHeader title="Plugin" description="Fitur tambahan bawaan. Nyalakan yang Anda perlukan; semuanya berlaku untuk situs ini saja." />
      <PluginsManager initial={s.plugins} />
    </>
  );
}
