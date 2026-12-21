"use server";
/** Server actions for reusable blocks (blocks.manage). */
import { revalidatePath } from "next/cache";
import { and, asc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { reusableBlocks } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { sanitizeContent } from "@/lib/sanitize";
import { slugify, type ActionResult } from "@/lib/utils";

function fail(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Isian tidak valid" };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

const blockSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Beri nama blok").max(80),
  key: z.string().trim().max(60).default(""),
  content: z.string().max(200_000).default(""),
});

export async function saveBlockAction(input: z.input<typeof blockSchema>): Promise<ActionResult<{ id: string; key: string }>> {
  try {
    const ctx = await assertPermission("blocks.manage");
    const v = blockSchema.parse(input);
    const key = slugify(v.key || v.name).slice(0, 60).replace(/-+$/, "") || "blok";
    const [clash] = await db.select({ id: reusableBlocks.id }).from(reusableBlocks).where(and(eq(reusableBlocks.siteId, ctx.site.id), eq(reusableBlocks.key, key), v.id ? ne(reusableBlocks.id, v.id) : undefined));
    if (clash) return { ok: false, error: "Kode blok itu sudah dipakai blok lain.", fieldErrors: { key: ["Sudah dipakai"] } };
    const values = { name: v.name, key, content: sanitizeContent(v.content), updatedAt: new Date() };
    let id = v.id;
    if (id) {
      const done = await db.update(reusableBlocks).set(values).where(and(eq(reusableBlocks.id, id), eq(reusableBlocks.siteId, ctx.site.id))).returning({ id: reusableBlocks.id });
      if (!done.length) return { ok: false, error: "Blok tidak ditemukan" };
    } else {
      [{ id }] = await db.insert(reusableBlocks).values({ ...values, siteId: ctx.site.id }).returning({ id: reusableBlocks.id });
    }
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: v.id ? "block.updated" : "block.created", entityType: "block", entityId: id, summary: `${v.id ? "Memperbarui" : "Membuat"} blok “${v.name}”` });
    revalidatePath("/", "layout");
    return { ok: true, data: { id: id!, key }, message: "Blok disimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteBlockAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("blocks.manage");
    const [b] = await db.delete(reusableBlocks).where(and(eq(reusableBlocks.id, z.uuid().parse(id)), eq(reusableBlocks.siteId, ctx.site.id))).returning({ name: reusableBlocks.name });
    if (!b) return { ok: false, error: "Blok tidak ditemukan" };
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "block.deleted", entityType: "block", entityId: id, summary: `Menghapus blok “${b.name}”` });
    revalidatePath("/", "layout");
    return { ok: true, message: "Blok dihapus" };
  } catch (e) {
    return fail(e);
  }
}

/** For the editor's "Sisipkan blok" dialog; anyone who can write content may list blocks. */
export async function listBlocksAction(): Promise<ActionResult<{ name: string; key: string }[]>> {
  try {
    const ctx = await assertPermission("dashboard.view");
    const rows = await db.select({ name: reusableBlocks.name, key: reusableBlocks.key }).from(reusableBlocks).where(eq(reusableBlocks.siteId, ctx.site.id)).orderBy(asc(reusableBlocks.name));
    return { ok: true, data: rows };
  } catch (e) {
    return fail(e);
  }
}
