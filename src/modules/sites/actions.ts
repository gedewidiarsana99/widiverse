"use server";
/** Multi-website (tenant) management — super admins only. */
import { revalidatePath } from "next/cache";
import { and, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roles, siteDomains, siteMembers, siteSettings, sites, menus, widgets } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { defaultSettings } from "@/lib/settings-schema";
import { slugify, type ActionResult } from "@/lib/utils";

const domainRe = /^(?=.{1,253}$)(localhost|(\d{1,3}\.){3}\d{1,3}|([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})$/;

const schema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).default(""),
  domains: z.array(z.string().trim().toLowerCase().regex(domainRe, "Domain tidak valid")).min(1, "Minimal satu domain").max(20),
  themeKey: z.string().default("default"),
});

export async function saveSiteAction(input: z.input<typeof schema>): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await assertPermission("sites.manage");
    const v = schema.parse(input);
    for (const d of v.domains) {
      const [taken] = await db.select({ siteId: siteDomains.siteId }).from(siteDomains).where(and(eq(siteDomains.domain, d), v.id ? ne(siteDomains.siteId, v.id) : undefined));
      if (taken) return { ok: false, error: `Domain ${d} sudah dipakai website lain` };
    }
    let id = v.id;
    await db.transaction(async (tx) => {
      if (id) {
        await tx.update(sites).set({ name: v.name, description: v.description }).where(eq(sites.id, id));
      } else {
        let slug = slugify(v.name) || "site";
        for (let i = 2; (await tx.select({ id: sites.id }).from(sites).where(eq(sites.slug, slug))).length; i++) slug = `${slugify(v.name)}-${i}`;
        const [row] = await tx.insert(sites).values({ name: v.name, slug, description: v.description, themeKey: v.themeKey }).returning({ id: sites.id });
        id = row.id;
        const s = defaultSettings();
        s.general.siteName = v.name;
        s.general.tagline = v.description;
        s.general.siteUrl = v.domains[0] === "localhost" ? "" : `https://${v.domains[0]}`;
        for (const [key, value] of Object.entries(s)) await tx.insert(siteSettings).values({ siteId: id, key, value });
        const [superRole] = await tx.select().from(roles).where(eq(roles.key, "super_admin"));
        await tx.insert(siteMembers).values({ siteId: id, userId: ctx.user.id, roleId: superRole.id });
        await tx.insert(menus).values([{ siteId: id, name: "Menu Utama", location: "header" }, { siteId: id, name: "Menu Footer", location: "footer" }]);
        await tx.insert(widgets).values([{ siteId: id, area: "sidebar", type: "search", title: "Cari", sortOrder: 0 }, { siteId: id, area: "sidebar", type: "recent_posts", title: "Terbaru", settings: { count: 5 }, sortOrder: 1 }]);
      }
      await tx.delete(siteDomains).where(eq(siteDomains.siteId, id!));
      await tx.insert(siteDomains).values(v.domains.map((domain, i) => ({ siteId: id!, domain, isPrimary: i === 0 })));
    });
    await logActivity({ siteId: id!, userId: ctx.user.id, action: v.id ? "site.updated" : "site.created", summary: `${v.id ? "Memperbarui" : "Membuat"} website ${v.name}` });
    revalidatePath("/admin", "layout");
    return { ok: true, data: { id: id! }, message: "Website disimpan" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : e instanceof z.ZodError ? e.issues[0].message : "Gagal menyimpan" };
  }
}

export async function deleteSiteAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("sites.manage");
    const [site] = await db.select().from(sites).where(and(eq(sites.id, id), isNull(sites.deletedAt)));
    if (!site) return { ok: false, error: "Tidak ditemukan" };
    if (site.isDefault) return { ok: false, error: "Website default tidak dapat dihapus" };
    // Soft delete: data stays for recovery; domains are released.
    await db.update(sites).set({ deletedAt: new Date() }).where(eq(sites.id, id));
    await db.delete(siteDomains).where(eq(siteDomains.siteId, id));
    await logActivity({ siteId: null, userId: ctx.user.id, action: "site.deleted", summary: `Menghapus website ${site.name}` });
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Website dinonaktifkan" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal" };
  }
}
