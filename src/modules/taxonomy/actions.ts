"use server";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categories, tags } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { sanitizePlain } from "@/lib/sanitize";
import { slugify, type ActionResult } from "@/lib/utils";

const termSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Nama wajib diisi").max(100),
  slug: z.string().trim().max(120).optional().default(""),
  description: z.string().max(2000).optional().default(""),
  parentId: z.union([z.uuid(), z.literal("")]).optional().default(""),
  imageId: z.union([z.uuid(), z.literal("")]).optional().default(""),
});
export type TermInput = z.input<typeof termSchema>;

function err(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Input tidak valid" };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan" };
}

async function isDescendant(siteId: string, candidateParent: string, id: string): Promise<boolean> {
  let cur: string | null = candidateParent;
  for (let i = 0; cur && i < 50; i++) {
    if (cur === id) return true;
    const [row] = await db.select({ p: categories.parentId }).from(categories).where(and(eq(categories.id, cur), eq(categories.siteId, siteId)));
    cur = row?.p ?? null;
  }
  return false;
}

export async function saveCategoryAction(input: TermInput): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("taxonomy.manage");
    const v = termSchema.parse(input);
    const slug = slugify(v.slug || v.name);
    if (!slug) return { ok: false, error: "Slug tidak valid" };
    const [dup] = await db.select({ id: categories.id }).from(categories).where(and(eq(categories.siteId, ctx.site.id), eq(categories.slug, slug), v.id ? ne(categories.id, v.id) : undefined));
    if (dup) return { ok: false, error: "Slug sudah dipakai kategori lain" };
    if (v.id && v.parentId && (await isDescendant(ctx.site.id, v.parentId, v.id))) return { ok: false, error: "Induk tidak valid (membentuk siklus)" };
    const values = { name: sanitizePlain(v.name), slug, description: v.description, parentId: v.parentId || null, imageId: v.imageId || null };
    if (v.id) await db.update(categories).set(values).where(and(eq(categories.id, v.id), eq(categories.siteId, ctx.site.id)));
    else await db.insert(categories).values({ ...values, siteId: ctx.site.id });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: v.id ? "category.updated" : "category.created", entityType: "category", summary: `Kategori “${values.name}”` });
    revalidatePath("/admin/categories");
    revalidatePath("/", "layout");
    return { ok: true, message: "Kategori disimpan" };
  } catch (e) {
    return err(e);
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("taxonomy.manage");
    const [cat] = await db.select().from(categories).where(and(eq(categories.id, id), eq(categories.siteId, ctx.site.id)));
    if (!cat) return { ok: false, error: "Tidak ditemukan" };
    // Re-parent children to the deleted category's parent.
    await db.update(categories).set({ parentId: cat.parentId }).where(and(eq(categories.parentId, id), eq(categories.siteId, ctx.site.id)));
    await db.delete(categories).where(eq(categories.id, id));
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "category.deleted", entityType: "category", summary: `Menghapus kategori “${cat.name}”` });
    revalidatePath("/admin/categories");
    return { ok: true, message: "Kategori dihapus" };
  } catch (e) {
    return err(e);
  }
}

export async function saveTagAction(input: TermInput): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("taxonomy.manage");
    const v = termSchema.parse(input);
    const slug = slugify(v.slug || v.name);
    const [dup] = await db.select({ id: tags.id }).from(tags).where(and(eq(tags.siteId, ctx.site.id), eq(tags.slug, slug), v.id ? ne(tags.id, v.id) : undefined));
    if (dup) return { ok: false, error: "Slug sudah dipakai tag lain" };
    const values = { name: sanitizePlain(v.name), slug, description: v.description };
    if (v.id) await db.update(tags).set(values).where(and(eq(tags.id, v.id), eq(tags.siteId, ctx.site.id)));
    else await db.insert(tags).values({ ...values, siteId: ctx.site.id });
    revalidatePath("/admin/tags");
    return { ok: true, message: "Tag disimpan" };
  } catch (e) {
    return err(e);
  }
}

export async function deleteTagAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("taxonomy.manage");
    await db.delete(tags).where(and(eq(tags.id, id), eq(tags.siteId, ctx.site.id)));
    revalidatePath("/admin/tags");
    return { ok: true, message: "Tag dihapus" };
  } catch (e) {
    return err(e);
  }
}
