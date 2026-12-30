import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { categories, pages } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";
import { SettingsTabs } from "./settings-tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicBaseUrl } from "@/lib/site-url";
import { cronToken, lastCronRun } from "@/modules/cron/service";
import { CopyCommand } from "./cron-card";

export const metadata = { title: "Pengaturan" };

export default async function SettingsPage() {
  const ctx = await requireAdmin("settings.manage");
  const [settings, pageList, catList] = await Promise.all([
    getSettings(ctx.site.id),
    db.select({ id: pages.id, title: pages.title }).from(pages).where(and(eq(pages.siteId, ctx.site.id), inArray(pages.status, ["published"]))).orderBy(asc(pages.title)),
    db.select({ id: categories.id, name: categories.name }).from(categories).where(eq(categories.siteId, ctx.site.id)).orderBy(asc(categories.name)),
  ]);
  const base = (await getPublicBaseUrl(ctx.site.id)).replace(/\/$/, "");
  const last = lastCronRun();
  const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: settings.general.timezone });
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
      <Card className="mt-6 max-w-3xl">
        <CardHeader><CardTitle>Tugas terjadwal (cron)</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Jalankan perintah ini setiap 5 menit dari cron hosting (cPanel → <b>Cron Jobs</b>, pilih &ldquo;Once Per Five Minutes&rdquo;). Tugasnya:
            menerbitkan artikel/halaman terjadwal beserta webhook dan newsletter-nya, mengosongkan cache situs, meneruskan newsletter yang terhenti, dan membuat backup otomatis.
          </p>
          <CopyCommand command={`curl -fsS "${base}/api/cron?token=${cronToken()}" > /dev/null 2>&1`} />
          <p className="text-xs text-muted-foreground">
            {last
              ? `Terakhir berjalan ${fmt.format(new Date(last.at))}: ${last.publishedPosts} artikel dan ${last.publishedPages} halaman diterbitkan, ${last.resumedCampaigns} newsletter dilanjutkan, ${last.startedBackups} backup dimulai.`
              : "Belum berjalan sejak server terakhir dinyalakan."}{" "}
            Jaga token ini seperti kata sandi. Tanpa cron, artikel terjadwal tetap tampil tepat waktu, tetapi webhook dan newsletter-nya tidak terkirim, dan backup otomatis tidak berjalan.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
