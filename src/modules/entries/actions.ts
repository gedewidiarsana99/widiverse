"use server";
/** Server actions for custom content types (types.manage) and their entries (entries.manage). */
import { after } from "next/server";
import { dispatchWebhook } from "@/lib/webhooks";
import { and, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contentTypes, entries, media } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { sanitizeContent } from "@/lib/sanitize";
import { slugify, stripHtml, truncate, type ActionResult } from "@/lib/utils";
import { seoSchema, zodFieldErrors } from "@/modules/content/schemas";
import { cleanFieldValues, contentTypeSchema, type ContentTypeInput } from "./fields";
import { revalidate } from "@/lib/public-cache";
import { redirectMovedPath, wasPublic } from "@/modules/seo/auto-redirect";

function fail(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

/* ---------------- content types ---------------- */

export async function saveContentTypeAction(input: ContentTypeInput): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await assertPermission("types.manage");
    const parsed = contentTypeSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Periksa kembali isian Anda.", fieldErrors: zodFieldErrors(parsed.error) };
    const v = parsed.data;
    const [clash] = await db.select({ id: contentTypes.id }).from(contentTypes).where(and(eq(contentTypes.siteId, ctx.site.id), eq(contentTypes.key, v.key), v.id ? ne(contentTypes.id, v.id) : undefined));
    if (clash) return { ok: false, error: "Alamat (key) itu sudah dipakai jenis konten lain.", fieldErrors: { key: ["Sudah dipakai"] } };
    const values = { key: v.key, name: v.name, singular: v.singular, description: v.description || null, hasArchive: v.hasArchive, fields: v.fields, updatedAt: new Date() };
    let id = v.id;
    if (id) {
      const done = await db.update(contentTypes).set(values).where(and(eq(contentTypes.id, id), eq(contentTypes.siteId, ctx.site.id))).returning({ id: contentTypes.id });
      if (!done.length) throw new PermissionError("Jenis konten tidak ditemukan.");
    } else {
      [{ id }] = await db.insert(contentTypes).values({ ...values, siteId: ctx.site.id }).returning({ id: contentTypes.id });
    }
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: v.id ? "content_type.updated" : "content_type.created", entityType: "content_type", entityId: id, summary: `${v.id ? "Memperbarui" : "Membuat"} jenis konten “${v.name}”` });
    revalidate("/admin", "layout");
    revalidate("/", "layout");
    return { ok: true, data: { id: id! }, message: "Jenis konten disimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteContentTypeAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("types.manage");
    const [t] = await db.select().from(contentTypes).where(and(eq(contentTypes.id, z.uuid().parse(id)), eq(contentTypes.siteId, ctx.site.id)));
    if (!t) throw new PermissionError("Jenis konten tidak ditemukan.");
    const [{ n }] = await db.select({ n: count() }).from(entries).where(eq(entries.typeId, t.id));
    if (n > 0) return { ok: false, error: `Masih ada ${n} entri ${t.name}. Hapus entrinya dulu.` };
    await db.delete(contentTypes).where(eq(contentTypes.id, t.id));
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "content_type.deleted", entityType: "content_type", entityId: t.id, summary: `Menghapus jenis konten “${t.name}”` });
    revalidate("/admin", "layout");
    return { ok: true, message: "Jenis konten dihapus" };
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- entries ---------------- */

const entrySchema = z.object({
  id: z.uuid().optional(),
  typeId: z.uuid(),
  title: z.string().trim().min(1, "Judul wajib diisi").max(250),
  slug: z.string().trim().max(120).optional().default(""),
  content: z.string().max(2_000_000).default(""),
  excerpt: z.string().max(1000).optional().default(""),
  status: z.enum(["draft", "published", "private"]).default("draft"),
  publishedAt: z.string().optional().nullable(),
  featuredImageId: z.uuid().nullable().optional(),
  fields: z.record(z.string(), z.unknown()).default({}),
  seo: seoSchema.default({ title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, noAds: false }),
});
export type EntryInput = z.input<typeof entrySchema>;

async function uniqueEntrySlug(typeId: string, wanted: string, exceptId?: string) {
  const base = slugify(wanted) || "entri";
  for (let i = 0; i < 50; i++) {
    const slug = i ? `${base}-${i + 1}` : base;
    const [hit] = await db.select({ id: entries.id }).from(entries).where(and(eq(entries.typeId, typeId), eq(entries.slug, slug), exceptId ? ne(entries.id, exceptId) : undefined));
    if (!hit) return slug;
  }
  return `${base}-${Date.now()}`;
}

export async function saveEntryAction(input: EntryInput): Promise<ActionResult<{ id: string; slug: string }>> {
  try {
    const ctx = await assertPermission("entries.manage");
    const parsed = entrySchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Periksa kembali isian Anda.", fieldErrors: zodFieldErrors(parsed.error) };
    const v = parsed.data;
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.id, v.typeId), eq(contentTypes.siteId, ctx.site.id)));
    if (!type) throw new PermissionError("Jenis konten tidak ditemukan.");
    const existing = v.id ? (await db.select().from(entries).where(and(eq(entries.id, v.id), eq(entries.typeId, type.id))))[0] : null;
    if (v.id && !existing) throw new PermissionError("Entri tidak ditemukan.");

    const { values: fieldValues, errors } = cleanFieldValues(type.fields, v.fields);
    if (Object.keys(errors).length) return { ok: false, error: Object.values(errors)[0], fieldErrors: Object.fromEntries(Object.entries(errors).map(([k, m]) => [`fields.${k}`, [m]])) };

    let featuredImageId = v.featuredImageId ?? null;
    if (featuredImageId) {
      const [img] = await db.select({ id: media.id }).from(media).where(and(eq(media.id, featuredImageId), eq(media.siteId, ctx.site.id)));
      featuredImageId = img?.id ?? null;
    }
    const content = sanitizeContent(v.content);
    let publishedAt = v.publishedAt ? new Date(v.publishedAt) : existing?.publishedAt ?? null;
    if (publishedAt && Number.isNaN(publishedAt.getTime())) publishedAt = null;
    if (v.status === "published" && !publishedAt) publishedAt = new Date();
    const status = v.status === "published" && publishedAt && publishedAt > new Date() ? "scheduled" : v.status;
    const slug = await uniqueEntrySlug(type.id, v.slug || v.title, existing?.id);
    const row = {
      title: v.title, slug, content, excerpt: v.excerpt?.trim() || truncate(stripHtml(content), 200) || null, status, publishedAt,
      featuredImageId, fields: fieldValues, seo: v.seo, updatedAt: new Date(),
    } as const;
    let id = existing?.id;
    if (id) await db.update(entries).set(row).where(eq(entries.id, id));
    else [{ id }] = await db.insert(entries).values({ ...row, siteId: ctx.site.id, typeId: type.id, authorId: ctx.user.id }).returning({ id: entries.id });
    const moved = !!existing && existing.slug !== slug && (await redirectMovedPath(ctx.site.id, `/${type.key}/${existing.slug}`, `/${type.key}/${slug}`, wasPublic(existing)));

    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: existing ? "entry.updated" : "entry.created", entityType: "entry", entityId: id, summary: `${existing ? "Memperbarui" : "Membuat"} ${type.singular} “${v.title}” (${status})` });
    if (status === "published") {
      const siteId = ctx.site.id;
      const event = existing?.status === "published" ? "entry.updated" : "entry.published";
      after(() => dispatchWebhook(siteId, event, { id, type: type.key, title: v.title, slug, fields: fieldValues }));
    }
    revalidate(`/admin/entries/${type.key}`);
    revalidate("/", "layout");
    return { ok: true, data: { id: id!, slug }, message: (status === "published" ? `${type.singular} diterbitkan` : status === "scheduled" ? `${type.singular} dijadwalkan` : "Tersimpan") + (moved ? ". Alamat lama dialihkan otomatis." : "") };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteEntriesAction(ids: string[]): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("entries.manage");
    const list = z.array(z.uuid()).min(1).max(200).parse(ids);
    let n = 0;
    for (const id of list) {
      const done = await db.delete(entries).where(and(eq(entries.id, id), eq(entries.siteId, ctx.site.id))).returning({ title: entries.title });
      n += done.length;
    }
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "entry.deleted", entityType: "entry", summary: `Menghapus ${n} entri konten kustom` });
    const siteId = ctx.site.id;
    if (n) after(() => dispatchWebhook(siteId, "entry.deleted", { ids: list }));
    revalidate("/admin/entries", "layout");
    revalidate("/", "layout");
    return { ok: true, message: `${n} entri dihapus` };
  } catch (e) {
    return fail(e);
  }
}
