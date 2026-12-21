"use server";
/** Themes, theme customisation, menus and widgets. */
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { menuItems, menus, sites, themeSettings, themes, widgets } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { themeConfigSchema } from "@/themes/types";
import { THEME_MANIFESTS } from "@/themes/manifests";
import type { ActionResult } from "@/lib/utils";

function err(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan" };
}
const refresh = () => revalidatePath("/", "layout");

/* ---------------- Themes ---------------- */

export async function activateThemeAction(key: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("themes.manage");
    const [t] = await db.select().from(themes).where(eq(themes.key, key));
    if (!t) return { ok: false, error: "Tema tidak ditemukan" };
    await db.update(sites).set({ themeKey: key }).where(eq(sites.id, ctx.site.id));
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "theme.activated", summary: `Mengaktifkan tema ${t.name}` });
    refresh();
    return { ok: true, message: `Tema ${t.name} diaktifkan` };
  } catch (e) {
    return err(e);
  }
}

export async function saveThemeSettingsAction(themeKey: string, input: unknown): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("themes.manage");
    const v = themeConfigSchema.parse(input);
    // Prevent breaking out of the <style> element.
    v.customCss = v.customCss.replace(/<\/?\s*style/gi, "");
    await db
      .insert(themeSettings)
      .values({ siteId: ctx.site.id, themeKey, settings: v })
      .onConflictDoUpdate({ target: [themeSettings.siteId, themeSettings.themeKey], set: { settings: v, updatedAt: new Date() } });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "theme.customized", summary: `Mengubah kustomisasi tema ${themeKey}` });
    refresh();
    return { ok: true, message: "Kustomisasi disimpan" };
  } catch (e) {
    return err(e);
  }
}

const uploadSchema = z.object({
  key: z.string().regex(/^[a-z0-9-]{3,40}$/, "key: huruf kecil, angka, tanda hubung"),
  name: z.string().min(1).max(80),
  version: z.string().max(20).default("1.0.0"),
  description: z.string().max(500).default(""),
  author: z.string().max(100).default(""),
  baseTheme: z.enum(THEME_MANIFESTS.map((m) => m.key) as [string, ...string[]]),
  defaults: themeConfigSchema.partial().default({}),
});

/**
 * Upload a declarative theme (theme.json). It extends one of the code themes
 * with its own defaults (colors, fonts, layouts, CSS). Executable code is never
 * accepted from uploads.
 */
export async function uploadThemeAction(json: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("themes.manage");
    let raw: unknown;
    try { raw = JSON.parse(json); } catch { return { ok: false, error: "File bukan JSON yang valid" }; }
    const m = uploadSchema.parse(raw);
    if (m.defaults.customCss) m.defaults.customCss = m.defaults.customCss.replace(/<\/?\s*style/gi, "");
    const [existing] = await db.select().from(themes).where(eq(themes.key, m.key));
    if (existing?.isSystem) return { ok: false, error: "Key tema bentrok dengan tema bawaan" };
    await db
      .insert(themes)
      .values({ key: m.key, name: m.name, version: m.version, description: m.description, author: m.author, baseTheme: m.baseTheme, manifest: m as unknown as Record<string, unknown>, isSystem: false })
      .onConflictDoUpdate({ target: themes.key, set: { name: m.name, version: m.version, description: m.description, author: m.author, baseTheme: m.baseTheme, manifest: m as unknown as Record<string, unknown> } });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "theme.uploaded", summary: `Mengunggah tema ${m.name}` });
    revalidatePath("/admin/appearance/themes");
    return { ok: true, message: `Tema ${m.name} terpasang` };
  } catch (e) {
    return err(e);
  }
}

export async function deleteThemeAction(key: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("themes.manage");
    const [t] = await db.select().from(themes).where(eq(themes.key, key));
    if (!t || t.isSystem) return { ok: false, error: "Tema bawaan tidak dapat dihapus" };
    const [inUse] = await db.select({ id: sites.id }).from(sites).where(eq(sites.themeKey, key)).limit(1);
    if (inUse) return { ok: false, error: "Tema sedang dipakai oleh website" };
    await db.delete(themes).where(eq(themes.key, key));
    await db.delete(themeSettings).where(eq(themeSettings.themeKey, key));
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "theme.deleted", summary: `Menghapus tema ${t.name}` });
    revalidatePath("/admin/appearance/themes");
    return { ok: true, message: "Tema dihapus" };
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Menus ---------------- */

export async function createMenuAction(name: string, location: string | null): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await assertPermission("appearance.manage");
    const n = z.string().trim().min(1).max(80).parse(name);
    if (location) await db.update(menus).set({ location: null }).where(and(eq(menus.siteId, ctx.site.id), eq(menus.location, location)));
    const [m] = await db.insert(menus).values({ siteId: ctx.site.id, name: n, location }).returning({ id: menus.id });
    refresh();
    return { ok: true, data: { id: m.id }, message: "Menu dibuat" };
  } catch (e) {
    return err(e);
  }
}

const itemSchema = z.object({
  id: z.string().max(60),
  parentId: z.string().max(60).nullable(),
  label: z.string().trim().min(1).max(100),
  url: z.string().trim().min(1).max(500).refine((u) => /^(\/|https?:\/\/|mailto:|tel:|#)/i.test(u), "URL tidak valid"),
  openInNewTab: z.boolean().default(false),
});

/** Replaces the menu's items with the submitted ordered list (drag-and-drop result). */
export async function saveMenuAction(menuId: string, data: { name: string; location: string | null; items: z.input<typeof itemSchema>[] }): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("appearance.manage");
    const [menu] = await db.select().from(menus).where(and(eq(menus.id, menuId), eq(menus.siteId, ctx.site.id)));
    if (!menu) return { ok: false, error: "Menu tidak ditemukan" };
    const items = z.array(itemSchema).max(200).parse(data.items);
    const name = z.string().trim().min(1).max(80).parse(data.name);
    const location = data.location === "header" || data.location === "footer" ? data.location : null;

    await db.transaction(async (tx) => {
      if (location) await tx.update(menus).set({ location: null }).where(and(eq(menus.siteId, ctx.site.id), eq(menus.location, location)));
      await tx.update(menus).set({ name, location }).where(eq(menus.id, menuId));
      await tx.delete(menuItems).where(eq(menuItems.menuId, menuId));
      const idMap = new Map<string, string>();
      // parents first (items are ordered; children reference earlier items)
      for (const [i, it] of items.entries()) {
        const [row] = await tx
          .insert(menuItems)
          .values({ menuId, label: it.label, url: it.url, openInNewTab: it.openInNewTab, sortOrder: i, parentId: it.parentId ? (idMap.get(it.parentId) ?? null) : null })
          .returning({ id: menuItems.id });
        idMap.set(it.id, row.id);
      }
    });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "menu.updated", summary: `Memperbarui menu “${name}”` });
    refresh();
    return { ok: true, message: "Menu disimpan" };
  } catch (e) {
    return err(e);
  }
}

export async function deleteMenuAction(menuId: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("appearance.manage");
    await db.delete(menus).where(and(eq(menus.id, menuId), eq(menus.siteId, ctx.site.id)));
    refresh();
    return { ok: true, message: "Menu dihapus" };
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Widgets ---------------- */

const WIDGET_TYPES = ["search", "recent_posts", "popular_posts", "categories", "tags", "social", "html", "block"] as const;

const widgetSchema = z.object({
  id: z.string().max(60),
  type: z.enum(WIDGET_TYPES),
  title: z.string().max(100).default(""),
  isActive: z.boolean().default(true),
  settings: z.object({ count: z.coerce.number().int().min(1).max(20).optional(), html: z.string().max(20000).optional(), blockId: z.uuid().optional() }).default({}),
});

/** Saves all widgets of an area in their drag-and-drop order. */
export async function saveWidgetsAction(area: "sidebar" | "footer", list: z.input<typeof widgetSchema>[]): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("appearance.manage");
    const items = z.array(widgetSchema).max(30).parse(list);
    if (items.some((w) => w.type === "html" && w.settings.html) && !ctx.can("code.inject")) return { ok: false, error: "Widget HTML khusus membutuhkan izin administrator." };
    await db.transaction(async (tx) => {
      const existing = await tx.select({ id: widgets.id }).from(widgets).where(and(eq(widgets.siteId, ctx.site.id), eq(widgets.area, area)));
      const keep = new Set(items.map((i) => i.id));
      const toDelete = existing.filter((e) => !keep.has(e.id)).map((e) => e.id);
      if (toDelete.length) await tx.delete(widgets).where(inArray(widgets.id, toDelete));
      for (const [i, w] of items.entries()) {
        const values = { type: w.type, title: w.title, isActive: w.isActive, settings: w.settings, sortOrder: i, area };
        if (existing.some((e) => e.id === w.id)) await tx.update(widgets).set(values).where(eq(widgets.id, w.id));
        else await tx.insert(widgets).values({ ...values, siteId: ctx.site.id });
      }
    });
    refresh();
    return { ok: true, message: "Widget disimpan" };
  } catch (e) {
    return err(e);
  }
}
