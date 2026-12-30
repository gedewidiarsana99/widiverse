/** GET: list media (JSON, for pickers). POST: upload (multipart/form-data, field "file"). */
import { NextResponse } from "next/server";
import { and, asc, desc, eq, ilike, isNull, or, count } from "drizzle-orm";
import { db } from "@/db";
import { media, mediaFolders } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { logActivity } from "@/lib/activity";
import { processUpload, UploadError } from "@/modules/media/service";

export async function GET(req: Request) {
  try {
    const ctx = await assertPermission("media.upload");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim();
    const kind = url.searchParams.get("kind");
    // folder: "all" (default), "none" (not in a folder) or a folder id
    const folder = url.searchParams.get("folder") ?? "all";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const per = 40;
    const where = and(
      eq(media.siteId, ctx.site.id),
      isNull(media.deletedAt),
      kind && kind !== "all" ? eq(media.kind, kind) : undefined,
      folder === "none" ? isNull(media.folderId) : /^[0-9a-f-]{36}$/i.test(folder) ? eq(media.folderId, folder) : undefined,
      q ? or(ilike(media.originalName, `%${q}%`), ilike(media.title, `%${q}%`), ilike(media.alt, `%${q}%`)) : undefined,
    );
    const [items, [{ total }], folders] = await Promise.all([
      db.select().from(media).where(where).orderBy(desc(media.createdAt)).limit(per).offset((page - 1) * per),
      db.select({ total: count() }).from(media).where(where),
      db.select({ id: mediaFolders.id, name: mediaFolders.name, parentId: mediaFolders.parentId }).from(mediaFolders).where(eq(mediaFolders.siteId, ctx.site.id)).orderBy(asc(mediaFolders.name)),
    ]);
    return NextResponse.json({ items, total, page, pages: Math.ceil(total / per), folders });
  } catch (e) {
    return NextResponse.json({ error: e instanceof PermissionError ? e.message : "Server error" }, { status: e instanceof PermissionError ? 403 : 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await assertPermission("media.upload");
    if (!(await rateLimit(`upload:${ctx.user.id}`, 60, 60_000)).ok) return NextResponse.json({ error: "Terlalu banyak unggahan, tunggu sebentar." }, { status: 429 });
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "File tidak ditemukan" }, { status: 400 });
    const folderField = form.get("folderId");
    let folderId: string | null = null;
    if (typeof folderField === "string" && /^[0-9a-f-]{36}$/i.test(folderField)) {
      const [f] = await db.select({ id: mediaFolders.id }).from(mediaFolders).where(and(eq(mediaFolders.id, folderField), eq(mediaFolders.siteId, ctx.site.id)));
      folderId = f?.id ?? null;
    }
    const row = await processUpload({ siteId: ctx.site.id, uploaderId: ctx.user.id, file, folderId });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "media.uploaded", entityType: "media", entityId: row.id, summary: `Mengunggah ${row.originalName}` });
    return NextResponse.json({ item: row }, { status: 201 });
  } catch (e) {
    if (e instanceof UploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof PermissionError) return NextResponse.json({ error: e.message }, { status: 403 });
    console.error(e);
    return NextResponse.json({ error: "Gagal mengunggah file" }, { status: 500 });
  }
}
