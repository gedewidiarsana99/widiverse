/** GET: list media (JSON, for pickers). POST: upload (multipart/form-data, field "file"). */
import { NextResponse } from "next/server";
import { and, desc, eq, ilike, isNull, or, count } from "drizzle-orm";
import { db } from "@/db";
import { media } from "@/db/schema";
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
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const per = 40;
    const where = and(
      eq(media.siteId, ctx.site.id),
      isNull(media.deletedAt),
      kind && kind !== "all" ? eq(media.kind, kind) : undefined,
      q ? or(ilike(media.originalName, `%${q}%`), ilike(media.title, `%${q}%`), ilike(media.alt, `%${q}%`)) : undefined,
    );
    const [items, [{ total }]] = await Promise.all([
      db.select().from(media).where(where).orderBy(desc(media.createdAt)).limit(per).offset((page - 1) * per),
      db.select({ total: count() }).from(media).where(where),
    ]);
    return NextResponse.json({ items, total, page, pages: Math.ceil(total / per) });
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
    const row = await processUpload({ siteId: ctx.site.id, uploaderId: ctx.user.id, file });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "media.uploaded", entityType: "media", entityId: row.id, summary: `Mengunggah ${row.originalName}` });
    return NextResponse.json({ item: row }, { status: 201 });
  } catch (e) {
    if (e instanceof UploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof PermissionError) return NextResponse.json({ error: e.message }, { status: 403 });
    console.error(e);
    return NextResponse.json({ error: "Gagal mengunggah file" }, { status: 500 });
  }
}
