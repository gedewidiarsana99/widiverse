"use server";
import { after } from "next/server";
import { dispatchWebhook } from "@/lib/webhooks";
import { cleanLanguage, resolveTranslationGroup } from "./translations";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { pages, postRevisions } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { sanitizeContent } from "@/lib/sanitize";
import type { ActionResult } from "@/lib/utils";
import { pageInputSchema, zodFieldErrors, type PageInput } from "./schemas";
import { parseDate, saveRevision, uniqueSlug } from "./helpers";
import { revalidate } from "@/lib/public-cache";
import { redirectMovedPath, wasPublic } from "@/modules/seo/auto-redirect";

function fail(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

export async function savePageAction(input: PageInput): Promise<ActionResult<{ id: string; slug: string; status: string }>> {
  try {
    const ctx = await assertPermission("pages.manage");
    const parsed = pageInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Periksa kembali isian Anda.", fieldErrors: zodFieldErrors(parsed.error) };
    const v = parsed.data;
    const [existing] = v.id ? await db.select().from(pages).where(and(eq(pages.id, v.id), eq(pages.siteId, ctx.site.id))) : [];
    if (v.id && !existing) return { ok: false, error: "Halaman tidak ditemukan" };

    let status = v.status;
    let publishedAt = parseDate(v.publishedAt) ?? existing?.publishedAt ?? null;
    if (status === "published" && !publishedAt) publishedAt = new Date();
    if (status === "published" && publishedAt! > new Date()) status = "scheduled";
    if (status === "scheduled" && !publishedAt) return { ok: false, error: "Tentukan tanggal terbit." };

    if (v.parentId && v.parentId === v.id) return { ok: false, error: "Halaman tidak bisa menjadi induk dirinya sendiri." };
    const content = sanitizeContent(v.content);
    const slug = await uniqueSlug(ctx.site.id, v.slug || v.title, existing ? { type: "page", id: existing.id } : undefined);
    const values = { title: v.title, slug, content, status, publishedAt, template: v.template, parentId: v.parentId ?? null, menuOrder: v.menuOrder, featuredImageId: v.featuredImageId ?? null, seo: v.seo,
      language: await cleanLanguage(ctx.site.id, v.language, existing?.language ?? null),
      translationGroup: await resolveTranslationGroup("page", ctx.site.id, existing?.id, existing?.translationGroup ?? null, v.translationOf) };

    let id: string;
    if (existing) {
      await db.update(pages).set({ ...values, deletedAt: null }).where(eq(pages.id, existing.id));
      id = existing.id;
    } else {
      const [row] = await db.insert(pages).values({ ...values, siteId: ctx.site.id, authorId: ctx.user.id }).returning({ id: pages.id });
      id = row.id;
    }
    const moved = !!existing && existing.slug !== slug && (await redirectMovedPath(ctx.site.id, `/${existing.slug}`, `/${slug}`, wasPublic(existing)));
    await saveRevision({ siteId: ctx.site.id, entityType: "page", entityId: id, authorId: ctx.user.id, title: v.title, content });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: existing ? "page.updated" : "page.created", entityType: "page", entityId: id, summary: `${existing ? "Memperbarui" : "Membuat"} halaman “${v.title}”` });
    if (status === "published") {
      const siteId = ctx.site.id;
      const event = existing?.status === "published" ? "page.updated" : "page.published";
      after(() => dispatchWebhook(siteId, event, { id, title: v.title, slug, status }));
    }
    revalidate("/", "layout");
    return { ok: true, data: { id, slug, status }, message: moved ? "Halaman tersimpan. Alamat lama dialihkan otomatis." : "Halaman tersimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function autosavePageAction(id: string, data: { title: string; content: string }): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("pages.manage");
    const [page] = await db.select().from(pages).where(and(eq(pages.id, id), eq(pages.siteId, ctx.site.id)));
    if (!page) return { ok: false, error: "Halaman tidak ditemukan" };
    const content = sanitizeContent(data.content ?? "");
    if (page.status === "draft") await db.update(pages).set({ title: data.title || page.title, content }).where(eq(pages.id, id));
    else await saveRevision({ siteId: ctx.site.id, entityType: "page", entityId: id, authorId: ctx.user.id, title: data.title || page.title, content, isAutosave: true });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deletePagesAction(ids: string[], permanent = false): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("pages.manage");
    const scoped = and(eq(pages.siteId, ctx.site.id), inArray(pages.id, ids));
    if (permanent) {
      await db.delete(postRevisions).where(inArray(postRevisions.entityId, ids));
      await db.delete(pages).where(scoped);
    } else {
      await db.update(pages).set({ status: "trash", deletedAt: new Date() }).where(scoped);
    }
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: permanent ? "page.deleted" : "page.trashed", entityType: "page", summary: `${permanent ? "Menghapus" : "Membuang"} ${ids.length} halaman` });
    const siteId = ctx.site.id;
    if (!permanent) after(() => dispatchWebhook(siteId, "page.deleted", { ids }));
    revalidate("/", "layout");
    return { ok: true, message: permanent ? "Halaman dihapus permanen" : "Halaman dipindahkan ke tempat sampah" };
  } catch (e) {
    return fail(e);
  }
}

export async function restorePagesAction(ids: string[]): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("pages.manage");
    await db.update(pages).set({ status: "draft", deletedAt: null }).where(and(eq(pages.siteId, ctx.site.id), inArray(pages.id, ids)));
    revalidate("/admin/pages");
    return { ok: true, message: "Halaman dipulihkan" };
  } catch (e) {
    return fail(e);
  }
}
