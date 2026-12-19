import { asc } from "drizzle-orm";
import { db } from "@/db";
import { themes } from "@/db/schema";
import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { THEME_MANIFESTS } from "@/themes/manifests";
import { ThemesGrid } from "./themes-grid";

export const metadata = { title: "Tema" };

export default async function ThemesPage() {
  const ctx = await requireAdmin("themes.manage");
  // Code themes added in src/themes are listed automatically (no re-seed needed).
  for (const m of THEME_MANIFESTS) {
    await db
      .insert(themes)
      .values({ key: m.key, name: m.name, version: m.version, description: m.description, author: m.author, isSystem: true, manifest: m as unknown as Record<string, unknown> })
      .onConflictDoUpdate({ target: themes.key, set: { name: m.name, version: m.version, description: m.description, manifest: m as unknown as Record<string, unknown> } });
  }
  const rows = await db.select().from(themes).orderBy(asc(themes.isSystem), asc(themes.name));
  const list = rows.map((t) => {
    const codeTheme = t.baseTheme ?? t.key;
    const defaults = { ...(THEME_MANIFESTS.find((m) => m.key === codeTheme)?.defaults ?? {}), ...((t.manifest as { defaults?: object }).defaults ?? {}) } as { primaryColor?: string; homepageLayout?: string; sidebar?: string; headingFont?: string };
    return { key: t.key, name: t.name, version: t.version, description: t.description, author: t.author, isSystem: t.isSystem, baseTheme: t.baseTheme, color: defaults.primaryColor ?? "#4f46e5", layout: defaults.homepageLayout ?? "list", sidebar: defaults.sidebar ?? "right", serif: defaults.headingFont === "serif" };
  });
  return (
    <>
      <PageHeader title="Tema" description="Aktifkan, pratinjau, atau unggah tema. Tema terpisah dari core CMS." />
      <ThemesGrid themes={list} active={ctx.site.themeKey} />
    </>
  );
}
