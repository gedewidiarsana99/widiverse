import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";
import { LanguagesForm } from "./languages-form";

export const metadata = { title: "Bahasa" };

export default async function LanguagesPage() {
  const ctx = await requireAdmin("settings.manage");
  const s = await getSettings(ctx.site.id);
  return (
    <>
      <PageHeader title="Bahasa" description="Tulis artikel dan halaman dalam beberapa bahasa, lalu hubungkan versi-versinya sebagai terjemahan." />
      <LanguagesForm initial={s.languages} main={s.general.language || "id"} />
    </>
  );
}
