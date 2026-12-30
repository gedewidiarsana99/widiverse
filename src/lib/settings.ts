import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { siteSettings } from "@/db/schema";
import { publicCache, revalidatePublic } from "./public-cache";
import { defaultSettings, settingsSchemas, SETTINGS_GROUPS, type Settings, type SettingsGroup } from "./settings-schema";

/**
 * All settings for a site, merged over defaults and validated. Deduplicated per
 * request and shared between requests (emptied by every admin save).
 */
export const getSettings = cache((siteId: string) => loadSettings(siteId));

const loadSettings = publicCache("settings", async (siteId: string): Promise<Settings> => {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.siteId, siteId));
  const out = defaultSettings() as Record<SettingsGroup, unknown>;
  for (const row of rows) {
    if (!SETTINGS_GROUPS.includes(row.key as SettingsGroup)) continue;
    const g = row.key as SettingsGroup;
    const parsed = settingsSchemas[g].safeParse({ ...(out[g] as object), ...(row.value as object) });
    if (parsed.success) out[g] = parsed.data;
  }
  return out as Settings;
});

export async function saveSettingsGroup<G extends SettingsGroup>(siteId: string, group: G, value: Settings[G]) {
  await db
    .insert(siteSettings)
    .values({ siteId, key: group, value })
    .onConflictDoUpdate({ target: [siteSettings.siteId, siteSettings.key], set: { value, updatedAt: new Date() } });
  revalidatePublic();
}
