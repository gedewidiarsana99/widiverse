"use server";
/**
 * Post server actions: create/update, autosave, delete/trash/restore, bulk
 * actions and revision restore. Every action validates input with Zod and
 * enforces RBAC + tenant scoping.
 */
import { dispatchWebhook } from "@/lib/webhooks";
import { cleanLanguage, resolveTranslationGroup } from "./translations";
import { after } from "next/server";
import { and, eq, inArray, notExists } from "drizzle-orm";
import { notify } from "@/modules/notifications/service";
import { isCoAuthor, listReviewers, siteMemberIds } from "./editorial";
import { db } from "@/db";
import { postAuthors, postCategories, postRevisions, postTags, posts, series, tags, categories } from "@/db/schema";
import { assertPermission, PermissionError, type AdminContext } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { sanitizeContent } from "@/lib/sanitize";
import { slugify, stripHtml, truncate, type ActionResult } from "@/lib/utils";
import { postInputSchema, zodFieldErrors, type PostInput } from "./schemas";
import { parseDate, saveRevision, uniqueSlug } from "./helpers";
import { revalidate } from "@/lib/public-cache";
import { postPath } from "@/lib/permalink";
import { getSettings } from "@/lib/settings";
import { redirectMovedPath, wasPublic } from "@/modules/seo/auto-redirect";

function fail(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

async function loadOwned(ctx: AdminContext, id: string, mode: "edit" | "delete") {
  const [post] = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.siteId, ctx.site.id))).limit(1);
  if (!post) throw new PermissionError("Artikel tidak ditemukan.");
  // Co-authors may edit (not delete) the post.
  const own = post.authorId === ctx.user.id || (mode === "edit" && (await isCoAuthor(post.id, ctx.user.id)));
  const ok = mode === "edit" ? ctx.can("posts.edit_any") || (own && ctx.can("posts.edit_own")) : ctx.can("posts.delete_any") || (own && ctx.can("posts.delete_own"));
  if (!ok) throw new PermissionError("Anda tidak boleh mengubah artikel ini.");
  // Contributors cannot edit once published.
  if (mode === "edit" && post.status === "published" && !ctx.can("posts.publish")) throw new PermissionError("Artikel yang sudah terbit hanya dapat diubah editor.");
  return post;
}

function revalidatePublic() {
  revalidate("/", "layout");
}

export async function savePostAction(input: PostInput): Promise<ActionResult<{ id: string; slug: string; status: string }>> {
  try {
    const ctx = await assertPermission("posts.create");
    const parsed = postInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Periksa kembali isian Anda.", fieldErrors: zodFieldErrors(parsed.error) };
    const v = parsed.data;

    const existing = v.id ? await loadOwned(ctx, v.id, "edit") : null;

    // Status rules: without posts.publish, "publish"-like states become "pending".
    let status = v.status;
    if (["published", "scheduled", "private"].includes(status) && !ctx.can("posts.publish")) status = "pending";
    let publishedAt = parseDate(v.publishedAt) ?? existing?.publishedAt ?? null;
    if (status === "published") {
      if (!publishedAt) publishedAt = new Date();
      if (publishedAt > new Date()) status = "scheduled";
    }
    if (status === "scheduled" && (!publishedAt || publishedAt <= new Date())) {
      if (!publishedAt) return { ok: false, error: "Tentukan tanggal terbit untuk penjadwalan.", fieldErrors: { publishedAt: ["Wajib untuk jadwal"] } };
      status = "published";
    }

    const content = sanitizeContent(v.content);
    const slug = await uniqueSlug(ctx.site.id, v.slug || v.title, existing ? { type: "post", id: existing.id } : undefined);
    const excerpt = v.excerpt?.trim() || truncate(stripHtml(content), 200);
    let authorId = existing?.authorId ?? ctx.user.id;
    if (v.authorId && v.authorId !== authorId && ctx.can("posts.edit_any")) authorId = v.authorId;

    // Editorial workflow: reviewer (must be able to publish) and co-authors.
    let assigneeId = existing?.assigneeId ?? null;
    if (v.assigneeId !== undefined && v.assigneeId !== assigneeId) {
      assigneeId = v.assigneeId && (await listReviewers(ctx.site.id)).some((u) => u.id === v.assigneeId) ? v.assigneeId : null;
    }
    const mayEditCoAuthors = !existing || existing.authorId === ctx.user.id || ctx.can("posts.edit_any");
    const coAuthorIds = v.coAuthorIds && mayEditCoAuthors ? (await siteMemberIds(ctx.site.id, [...new Set(v.coAuthorIds)])).filter((id) => id !== authorId) : null;

    // Only keep categories that belong to this site.
    const catIds = v.categoryIds.length
      ? (await db.select({ id: categories.id }).from(categories).where(and(eq(categories.siteId, ctx.site.id), inArray(categories.id, v.categoryIds)))).map((c) => c.id)
      : [];

    const values = {
      title: v.title,
      slug,
      content,
      excerpt,
      status,
      publishedAt,
      featuredImageId: v.featuredImageId ?? null,
      allowComments: v.allowComments,
      isFeatured: v.isFeatured,
      authorId,
      assigneeId,
      seo: v.seo,
      language: await cleanLanguage(ctx.site.id, v.language, existing?.language ?? null),
      translationGroup: await resolveTranslationGroup("post", ctx.site.id, existing?.id, existing?.translationGroup ?? null, v.translationOf),
    };

    const id = await db.transaction(async (tx) => {
      let postId: string;
      const seriesValues: { seriesId?: string | null; seriesPart?: number } = {};
      if (v.seriesName !== undefined) {
        seriesValues.seriesId = null;
        if (v.seriesName) {
          const [s] = await tx.insert(series).values({ siteId: ctx.site.id, name: v.seriesName }).onConflictDoUpdate({ target: [series.siteId, series.name], set: { updatedAt: new Date() } }).returning({ id: series.id });
          seriesValues.seriesId = s.id;
          seriesValues.seriesPart = v.seriesPart ?? 1;
        }
      }
      if (existing) {
        await tx.update(posts).set({ ...values, ...seriesValues, deletedAt: null }).where(eq(posts.id, existing.id));
        postId = existing.id;
      } else {
        const [row] = await tx.insert(posts).values({ ...values, ...seriesValues, siteId: ctx.site.id }).returning({ id: posts.id });
        postId = row.id;
      }
      if (existing?.seriesId && seriesValues.seriesId !== undefined && seriesValues.seriesId !== existing.seriesId) await dropEmptySeries(tx, ctx.site.id);
      await tx.delete(postCategories).where(eq(postCategories.postId, postId));
      if (catIds.length) await tx.insert(postCategories).values(catIds.map((categoryId) => ({ postId, categoryId })));

      if (coAuthorIds) {
        await tx.delete(postAuthors).where(eq(postAuthors.postId, postId));
        if (coAuthorIds.length) await tx.insert(postAuthors).values(coAuthorIds.map((userId, position) => ({ postId, userId, position })));
      }

      await tx.delete(postTags).where(eq(postTags.postId, postId));
      const tagNames = [...new Set(v.tags.map((t) => t.trim()).filter(Boolean))];
      for (const name of tagNames) {
        const tslug = slugify(name);
        if (!tslug) continue;
        const [tag] = await tx
          .insert(tags)
          .values({ siteId: ctx.site.id, name, slug: tslug })
          .onConflictDoUpdate({ target: [tags.siteId, tags.slug], set: { slug: tslug } })
          .returning({ id: tags.id });
        await tx.insert(postTags).values({ postId, tagId: tag.id }).onConflictDoNothing();
      }
      return postId;
    });

    // A new slug must not break links and search results that use the old one.
    let moved = false;
    if (existing && existing.slug !== slug) {
      const structure = (await getSettings(ctx.site.id)).writing.permalinkStructure;
      moved = await redirectMovedPath(ctx.site.id, postPath(existing, structure), postPath({ slug, publishedAt }, structure), wasPublic(existing));
    }

    await saveRevision({ siteId: ctx.site.id, entityType: "post", entityId: id, authorId: ctx.user.id, title: v.title, excerpt, content });
    await db.delete(postRevisions).where(and(eq(postRevisions.entityId, id), eq(postRevisions.isAutosave, true)));
    await logActivity({
      siteId: ctx.site.id,
      userId: ctx.user.id,
      action: existing ? "post.updated" : "post.created",
      entityType: "post",
      entityId: id,
      summary: `${existing ? "Memperbarui" : "Membuat"} artikel “${v.title}” (${status})`,
    });
    // Review workflow notifications.
    const siteId = ctx.site.id;
    const reviewer = assigneeId;
    const assigned = !!reviewer && reviewer !== existing?.assigneeId && reviewer !== ctx.user.id;
    if (assigned) {
      after(() => notify({ siteId, to: { userIds: [reviewer] }, category: "reviews", type: "post.assigned", title: `Anda diminta mereview “${v.title}”`, body: `Ditugaskan oleh ${ctx.user.name}.`, url: `/admin/posts/${id}` }));
    }
    if (status === "pending" && existing?.status !== "pending") {
      if (!assigned) after(() => notify({ siteId, to: reviewer ? { userIds: [reviewer] } : { permission: "posts.publish" }, exclude: [ctx.user.id], category: "reviews", type: "post.review_requested", title: `Artikel menunggu review: “${v.title}”`, body: `${ctx.user.name} mengirim artikel untuk direview.`, url: `/admin/posts/${id}` }));
    } else if (existing?.status === "pending" && (status === "published" || status === "scheduled") && authorId !== ctx.user.id) {
      after(() => notify({ siteId, to: { userIds: [authorId] }, category: "reviews", type: "post.approved", title: status === "published" ? `Artikel Anda diterbitkan: “${v.title}”` : `Artikel Anda dijadwalkan: “${v.title}”`, body: `Disetujui oleh ${ctx.user.name}.`, url: `/admin/posts/${id}` }));
    }
    if (status === "published") {
      const event = existing?.status === "published" ? "post.updated" : "post.published";
      after(() => dispatchWebhook(siteId, event, { id, title: v.title, slug, status, publishedAt: publishedAt?.toISOString() ?? null }));
      if (existing?.status !== "published") {
        after(async () => {
          const { announcePost } = await import("@/modules/newsletter/service");
          await announcePost(siteId, id);
        });
      }
    }
    revalidatePublic();
    revalidate("/admin/posts");
    return { ok: true, data: { id, slug, status }, message: (status === "published" ? (existing?.status === "published" ? "Artikel diperbarui" : "Artikel diterbitkan") : status === "scheduled" ? "Artikel dijadwalkan" : status === "pending" && existing?.status !== "pending" ? "Dikirim untuk review" : "Tersimpan") + (moved ? ". Alamat lama dialihkan otomatis." : "") };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Starts a new draft from an existing article: text, featured image, categories
 * and tags. What belongs to the original only (date, SEO texts, excerpt, series,
 * translations, comments, views) is left out.
 */
export async function duplicatePostAction(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await assertPermission("posts.create");
    const [src] = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.siteId, ctx.site.id))).limit(1);
    if (!src) throw new PermissionError("Artikel tidak ditemukan.");
    if (src.authorId !== ctx.user.id && !ctx.can("posts.edit_any") && !(await isCoAuthor(src.id, ctx.user.id))) throw new PermissionError("Anda tidak boleh menduplikat artikel ini.");
    const title = `${src.title.replace(/ \(salinan\)$/, "").slice(0, 235)} (salinan)`;
    const slug = await uniqueSlug(ctx.site.id, title);
    const newId = await db.transaction(async (tx) => {
      const [row] = await tx.insert(posts).values({
        siteId: ctx.site.id, authorId: ctx.user.id, title, slug, content: src.content, status: "draft",
        featuredImageId: src.featuredImageId, allowComments: src.allowComments, language: src.language,
      }).returning({ id: posts.id });
      const cats = await tx.select({ categoryId: postCategories.categoryId }).from(postCategories).where(eq(postCategories.postId, src.id));
      if (cats.length) await tx.insert(postCategories).values(cats.map((c) => ({ ...c, postId: row.id })));
      const tagRows = await tx.select({ tagId: postTags.tagId }).from(postTags).where(eq(postTags.postId, src.id));
      if (tagRows.length) await tx.insert(postTags).values(tagRows.map((t) => ({ ...t, postId: row.id })));
      return row.id;
    });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "post.created", entityType: "post", entityId: newId, summary: `Menduplikat artikel “${src.title}”` });
    revalidate("/admin/posts");
    return { ok: true, data: { id: newId }, message: "Salinan dibuat sebagai draf" };
  } catch (e) {
    return fail(e);
  }
}

/** Autosave: drafts are updated in place; published posts get an autosave revision. */
export async function autosavePostAction(id: string, data: { title: string; content: string; excerpt?: string }): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("posts.create");
    const post = await loadOwned(ctx, id, "edit");
    const content = sanitizeContent(data.content ?? "");
    const title = (data.title ?? "").slice(0, 250) || post.title;
    if (post.status === "draft" || post.status === "pending") {
      await db.update(posts).set({ title, content, excerpt: data.excerpt ?? post.excerpt }).where(eq(posts.id, id));
    } else {
      await saveRevision({ siteId: ctx.site.id, entityType: "post", entityId: id, authorId: ctx.user.id, title, content, excerpt: data.excerpt, isAutosave: true });
    }
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function trashPostsAction(ids: string[]): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("posts.create");
    for (const id of ids) {
      await loadOwned(ctx, id, "delete");
      await db.update(posts).set({ status: "trash", deletedAt: new Date() }).where(eq(posts.id, id));
    }
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "post.trashed", entityType: "post", summary: `Memindahkan ${ids.length} artikel ke tempat sampah` });
    const siteId = ctx.site.id;
    after(() => dispatchWebhook(siteId, "post.deleted", { ids }));
    revalidatePublic();
    revalidate("/admin/posts");
    return { ok: true, message: `${ids.length} artikel dipindahkan ke tempat sampah` };
  } catch (e) {
    return fail(e);
  }
}

export async function restorePostsAction(ids: string[]): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("posts.create");
    for (const id of ids) {
      await loadOwned(ctx, id, "delete");
      await db.update(posts).set({ status: "draft", deletedAt: null }).where(eq(posts.id, id));
    }
    revalidate("/admin/posts");
    return { ok: true, message: `${ids.length} artikel dipulihkan sebagai draf` };
  } catch (e) {
    return fail(e);
  }
}

/** A series exists only while posts use it. */
async function dropEmptySeries(conn: Pick<typeof db, "delete" | "select">, siteId: string) {
  await conn.delete(series).where(and(eq(series.siteId, siteId), notExists(conn.select({ id: posts.id }).from(posts).where(eq(posts.seriesId, series.id)))));
}

export async function deletePostsPermanentlyAction(ids: string[]): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("posts.create");
    for (const id of ids) {
      const p = await loadOwned(ctx, id, "delete");
      if (p.status !== "trash") throw new PermissionError("Hanya artikel di tempat sampah yang dapat dihapus permanen.");
      await db.delete(postRevisions).where(eq(postRevisions.entityId, id));
      await db.delete(posts).where(eq(posts.id, id));
    }
    await dropEmptySeries(db, ctx.site.id);
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "post.deleted", entityType: "post", summary: `Menghapus permanen ${ids.length} artikel` });
    revalidate("/admin/posts");
    return { ok: true, message: "Artikel dihapus permanen" };
  } catch (e) {
    return fail(e);
  }
}

export async function bulkStatusAction(ids: string[], status: "draft" | "published"): Promise<ActionResult> {
  try {
    const ctx = await assertPermission(status === "published" ? "posts.publish" : "posts.create");
    for (const id of ids) {
      const p = await loadOwned(ctx, id, "edit");
      await db.update(posts).set({ status, publishedAt: status === "published" ? (p.publishedAt ?? new Date()) : p.publishedAt, deletedAt: null }).where(eq(posts.id, id));
    }
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "post.bulk_status", entityType: "post", summary: `Mengubah status ${ids.length} artikel menjadi ${status}` });
    revalidatePublic();
    revalidate("/admin/posts");
    return { ok: true, message: `Status ${ids.length} artikel diperbarui` };
  } catch (e) {
    return fail(e);
  }
}

export async function restoreRevisionAction(revisionId: string): Promise<ActionResult<{ title: string; content: string; excerpt: string | null }>> {
  try {
    const ctx = await assertPermission("posts.create");
    const [rev] = await db.select().from(postRevisions).where(and(eq(postRevisions.id, revisionId), eq(postRevisions.siteId, ctx.site.id)));
    if (!rev) return { ok: false, error: "Revisi tidak ditemukan" };
    if (rev.entityType === "post") await loadOwned(ctx, rev.entityId, "edit");
    else if (!ctx.can("pages.manage")) throw new PermissionError("Tidak diizinkan");
    // Returned to the editor; it becomes the post content on the next save.
    return { ok: true, data: { title: rev.title, content: rev.content, excerpt: rev.excerpt } };
  } catch (e) {
    return fail(e);
  }
}
