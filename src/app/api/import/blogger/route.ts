/**
 * Blogger import API (administrators).
 *   POST multipart { file }                       → parse + summary (nothing written)
 *   PUT  json { token, offset, options }          → import the next batch
 *   DELETE ?token=                                → discard a prepared import
 */
import { z } from "zod";
import { getBackupContext, json } from "@/modules/backup/access";
import { BloggerParseError } from "@/modules/import/blogger-parse";
import { cancelBloggerImport, runBloggerBatch, startBloggerImport } from "@/modules/import/blogger";
import { logActivity } from "@/lib/activity";
import { revalidate } from "@/lib/public-cache";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const MAX_XML_BYTES = 200 * 1024 * 1024;

export async function POST(req: Request) {
  const ctx = await getBackupContext();
  if (!ctx) return json({ error: "Tidak diizinkan." }, 403);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size) return json({ error: "Pilih file backup Blogger (.xml / .atom)." }, 400);
  if (file.size > MAX_XML_BYTES) return json({ error: "File terlalu besar (maks. 200 MB)." }, 400);
  try {
    return json({ summary: await startBloggerImport(ctx, await file.text()) });
  } catch (e) {
    if (e instanceof BloggerParseError) return json({ error: e.message }, 400);
    console.error("[import] blogger parse failed", e);
    return json({ error: "File tidak bisa dibaca." }, 500);
  }
}

const runSchema = z.object({
  token: z.string(),
  offset: z.number().int().min(0),
  options: z.object({
    labelsAs: z.enum(["categories", "tags", "both"]),
    downloadImages: z.boolean(),
    importComments: z.boolean(),
    importDrafts: z.boolean(),
    createRedirects: z.boolean(),
    authorId: z.uuid(),
  }),
});

export async function PUT(req: Request) {
  const ctx = await getBackupContext();
  if (!ctx) return json({ error: "Tidak diizinkan." }, 403);
  const parsed = runSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Permintaan tidak valid." }, 400);
  const { token, offset, options } = parsed.data;
  const result = await runBloggerBatch(ctx, token, options, offset);
  if (!result) return json({ error: "Sesi import tidak ditemukan atau sudah selesai. Unggah ulang file Blogger." }, 404);
  if (result.done) {
    revalidate("/", "layout");
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "import.blogger", summary: `Import dari Blogger selesai (${result.total} entri)` });
  }
  return json({ result });
}

export async function DELETE(req: Request) {
  const ctx = await getBackupContext();
  if (!ctx) return json({ error: "Tidak diizinkan." }, 403);
  await cancelBloggerImport(ctx.site.id, new URL(req.url).searchParams.get("token") ?? "");
  return json({ ok: true });
}
