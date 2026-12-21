import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { categories, pages } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";
import { SettingsTabs } from "./settings-tabs";

export const metadata = { title: "Pengaturan" };

export default async function SettingsPage() {
  const ctx = await requireAdmin("settings.manage");
  const [settings, pageList, catList] = await Promise.all([
    getSettings(ctx.site.id),
    db.select({ id: pages.id, title: pages.title }).from(pages).where(and(eq(pages.siteId, ctx.site.id), inArray(pages.status, ["published"]))).orderBy(asc(pages.title)),
    db.select({ id: categories.id, name: categories.name }).from(categories).where(eq(categories.siteId, ctx.site.id)).orderBy(asc(categories.name)),
  ]);
  // Never send the stored SMTP password back to the browser.
  const safe = {
    ...settings,
    smtp: { ...settings.smtp, password: settings.smtp.password ? "__unchanged__" : "" },
    antispam: { ...settings.antispam, turnstileSecretKey: settings.antispam.turnstileSecretKey ? "__unchanged__" : "" },
  };
  return (
    <>
      <PageHeader title="Pengaturan" description="Pengaturan global website ini." />
      <SettingsTabs settings={safe} pages={pageList} categories={catList} canCode={ctx.can("code.inject")} canSeo={ctx.can("seo.manage")} />
    </>
  );
}
