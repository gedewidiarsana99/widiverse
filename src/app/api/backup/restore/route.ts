/**
 * POST /api/backup/restore — multipart: file (backup ZIP), confirm ("PULIHKAN").
 * With dryRun=1 only checks the archive and returns its summary.
 */
import { BackupError, inspectBackup, restoreBackup } from "@/modules/backup/service";
import { getBackupContext, json } from "@/modules/backup/access";
import { logActivity } from "@/lib/activity";
import { revalidate } from "@/lib/public-cache";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  const ctx = await getBackupContext();
  if (!ctx) return json({ error: "Tidak diizinkan." }, 403);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "Upload gagal dibaca." }, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return json({ error: "Pilih file backup (.zip)." }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    if (form.get("dryRun") === "1") {
      const { manifest, unzipped } = inspectBackup(bytes);
      const files = Object.keys(unzipped).filter((k) => k.startsWith("files/")).length;
      return json({ manifest: { createdAt: manifest.createdAt, site: manifest.site, counts: manifest.counts, files } });
    }
    if (form.get("confirm") !== "PULIHKAN") return json({ error: "Ketik PULIHKAN untuk konfirmasi." }, 400);
    const report = await restoreBackup(ctx, bytes);
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "backup.restored", summary: `Memulihkan backup ${file.name}`, meta: { counts: report.counts, files: report.files, createdUsers: report.createdUsers.length } });
    revalidate("/", "layout");
    return json({ report });
  } catch (e) {
    if (e instanceof BackupError) return json({ error: e.message }, 400);
    console.error("[backup] restore failed", e);
    return json({ error: "Restore gagal; data situs tidak diubah. " + (process.env.NODE_ENV !== "production" && e instanceof Error ? e.message : "") }, 500);
  }
}
