"use server";
/** Internal editorial notes on posts. Anyone who may edit the post (or reviews it) can read and add notes. */
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { postNotes, posts } from "@/db/schema";
import { assertPermission, PermissionError, type AdminContext } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { plainText } from "@/lib/sanitize";
import type { ActionResult } from "@/lib/utils";
import { notify } from "@/modules/notifications/service";
import { isCoAuthor, postParticipants } from "./editorial";

async function loadPost(ctx: AdminContext, postId: string) {
  const [post] = await db.select().from(posts).where(and(eq(posts.id, postId), eq(posts.siteId, ctx.site.id)));
  if (!post) throw new PermissionError("Artikel tidak ditemukan.");
  const ok = ctx.can("posts.edit_any") || post.authorId === ctx.user.id || post.assigneeId === ctx.user.id || (await isCoAuthor(post.id, ctx.user.id));
  if (!ok) throw new PermissionError("Anda tidak terlibat di artikel ini.");
  return post;
}

export async function addPostNoteAction(postId: string, body: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("posts.create");
    const post = await loadPost(ctx, z.uuid().parse(postId));
    const text = plainText(z.string().trim().min(1, "Catatan kosong").max(3000, "Catatan terlalu panjang").parse(body));
    if (!(await rateLimit(`note:${ctx.user.id}`, 20, 60_000)).ok) return { ok: false, error: "Terlalu banyak catatan, tunggu sebentar." };
    await db.insert(postNotes).values({ siteId: ctx.site.id, postId: post.id, userId: ctx.user.id, body: text });
    const siteId = ctx.site.id;
    after(async () => {
      const to = (await postParticipants(post.id)).filter((id) => id !== ctx.user.id);
      if (to.length) await notify({ siteId, to: { userIds: to }, category: "reviews", type: "post.note", title: `Catatan baru di “${post.title}”`, body: `${ctx.user.name}: ${text.slice(0, 160)}`, url: `/admin/posts/${post.id}` });
    });
    revalidatePath(`/admin/posts/${post.id}`);
    return { ok: true, message: "Catatan ditambahkan" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : e instanceof z.ZodError ? (e.issues[0]?.message ?? "Input tidak valid") : "Gagal menyimpan catatan" };
  }
}

export async function deletePostNoteAction(noteId: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("posts.create");
    const [note] = await db.select().from(postNotes).where(and(eq(postNotes.id, z.uuid().parse(noteId)), eq(postNotes.siteId, ctx.site.id)));
    if (!note) throw new PermissionError("Catatan tidak ditemukan.");
    if (note.userId !== ctx.user.id && !ctx.can("posts.edit_any")) throw new PermissionError("Anda hanya dapat menghapus catatan sendiri.");
    await db.delete(postNotes).where(eq(postNotes.id, note.id));
    revalidatePath(`/admin/posts/${note.postId}`);
    return { ok: true, message: "Catatan dihapus" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal menghapus" };
  }
}
