"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { media, mediaFolders } from "@/db/schema";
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

/* ---------------- folders ---------------- */

const folderName = z.string().trim().min(1, "Nama folder wajib diisi").max(80);

async function loadFolder(siteId: string, id: string) {
  const [f] = await db.select().from(mediaFolders).where(and(eq(mediaFolders.id, id), eq(mediaFolders.siteId, siteId)));
  if (!f) throw new PermissionError("Folder tidak ditemukan");
  return f;
}

export async function createFolderAction(name: string, parentId: string | null): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await assertPermission("media.upload");
    const n = folderName.parse(name);
    if (parentId) await loadFolder(ctx.site.id, z.uuid().parse(parentId));
    const [row] = await db.insert(mediaFolders).values({ siteId: ctx.site.id, parentId, name: n }).returning({ id: mediaFolders.id });
    return { ok: true, data: { id: row.id }, message: "Folder dibuat" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : e instanceof z.ZodError ? (e.issues[0]?.message ?? "Input tidak valid") : "Gagal membuat folder" };
  }
}

export async function renameFolderAction(id: string, name: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("media.manage_any");
    await loadFolder(ctx.site.id, z.uuid().parse(id));
    await db.update(mediaFolders).set({ name: folderName.parse(name) }).where(eq(mediaFolders.id, id));
    return { ok: true, message: "Folder diganti nama" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : e instanceof z.ZodError ? (e.issues[0]?.message ?? "Input tidak valid") : "Gagal" };
  }
}

/** Deletes a folder; its files and sub-folders move up to the parent folder. */
export async function deleteFolderAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("media.manage_any");
    const f = await loadFolder(ctx.site.id, z.uuid().parse(id));
    await db.transaction(async (tx) => {
      await tx.update(media).set({ folderId: f.parentId }).where(and(eq(media.siteId, ctx.site.id), eq(media.folderId, f.id)));
      await tx.update(mediaFolders).set({ parentId: f.parentId }).where(and(eq(mediaFolders.siteId, ctx.site.id), eq(mediaFolders.parentId, f.id)));
      await tx.delete(mediaFolders).where(eq(mediaFolders.id, f.id));
    });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "media.folder_deleted", entityType: "media_folder", entityId: f.id, summary: `Menghapus folder media “${f.name}”` });
    return { ok: true, message: "Folder dihapus, isinya dipindah ke folder induk" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal menghapus folder" };
  }
}

export async function moveMediaAction(ids: string[], folderId: string | null): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("media.upload");
    const list = z.array(z.uuid()).min(1).max(200).parse(ids);
    if (folderId) await loadFolder(ctx.site.id, z.uuid().parse(folderId));
    const scope = and(eq(media.siteId, ctx.site.id), inArray(media.id, list), ctx.can("media.manage_any") ? undefined : eq(media.uploaderId, ctx.user.id));
    const moved = await db.update(media).set({ folderId }).where(scope).returning({ id: media.id });
    revalidatePath("/admin/media");
    return moved.length ? { ok: true, message: `${moved.length} media dipindahkan` } : { ok: false, error: "Anda hanya dapat memindahkan media milik Anda." };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal memindahkan" };
  }
}
