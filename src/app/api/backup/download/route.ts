/** GET /api/backup/download?media=0|1 — streams a fresh backup ZIP of the current site. */
import { createBackup } from "@/modules/backup/service";
import { getBackupContext, json } from "@/modules/backup/access";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const ctx = await getBackupContext();
  if (!ctx) return json({ error: "Tidak diizinkan." }, 403);
  const includeMedia = new URL(req.url).searchParams.get("media") !== "0";
  const { bytes, filename, manifest } = await createBackup(ctx.site.id, { includeMedia });
  await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "backup.created", summary: `Mengunduh backup ${filename}`, meta: { counts: manifest.counts, files: manifest.files.length, includeMedia } });
  return new Response(new Blob([bytes as BlobPart]), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(bytes.length),
      "Cache-Control": "no-store",
    },
  });
}
