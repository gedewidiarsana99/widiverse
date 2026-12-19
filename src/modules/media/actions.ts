"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { media } from "@/db/schema";
import { assertPermission, PermissionError, type AdminContext } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import type { ActionResult } from "@/lib/utils";
import { deleteMediaFiles } from "./service";

const updateSchema = z.object({
  id: z.uuid(),
  filename: z.string().trim().min(1).max(200),
  alt: z.string().max(300).default(""),
  title: z.string().max(200).default(""),
  caption: z.string().max(1000).default(""),
});

async function loadMedia(ctx: AdminContext, id: string) {
  const [row] = await db.select().from(media).where(and(eq(media.id, id), eq(media.siteId, ctx.site.id)));
  if (!row) throw new PermissionError("Media tidak ditemukan");
  if (row.uploaderId !== ctx.user.id && !ctx.can("media.manage_any")) throw new PermissionError("Anda hanya dapat mengubah media milik Anda.");
  return row;
}

export async function updateMediaAction(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("media.upload");
    const v = updateSchema.parse(input);
    await loadMedia(ctx, v.id);
    await db.update(media).set({ filename: v.filename, alt: v.alt, title: v.title, caption: v.caption }).where(eq(media.id, v.id));
    revalidatePath("/admin/media");
    return { ok: true, message: "Detail media disimpan" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : e instanceof z.ZodError ? "Input tidak valid" : "Gagal menyimpan" };
  }
}

export async function deleteMediaAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("media.upload");
    const row = await loadMedia(ctx, id);
    await db.delete(media).where(eq(media.id, id));
    await deleteMediaFiles(row);
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "media.deleted", entityType: "media", entityId: id, summary: `Menghapus ${row.originalName}` });
    revalidatePath("/admin/media");
    return { ok: true, message: "Media dihapus" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal menghapus" };
  }
}
