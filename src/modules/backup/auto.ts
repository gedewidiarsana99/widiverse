/**
 * Automatic backups, started by /api/cron (src/modules/cron/service.ts) or by
 * hand from Admin → Backup & Restore.
 *
 * - One ZIP per run in BACKUP_DIR/<siteId>/terjadwal-*.zip; only the newest
 *   `keep` are kept. Safety copies made before a restore are never pruned.
 * - Optionally emails a data-only copy, so one copy lives off the server.
 * - The last attempt is recorded in auto-status.json next to the backups, so
 *   the schedule survives restarts. An attempt that never finished (the host
 *   killed the process, usually for memory) is retried without media files.
 */
import "server-only";
import { isNull } from "drizzle-orm";
import { db } from "@/db";
import { sites } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { emailTemplate, sendMail } from "@/lib/mail";
import { getSettings } from "@/lib/settings";
import type { Settings } from "@/lib/settings-schema";
import { notify } from "@/modules/notifications/service";
import { createBackup, deleteSavedBackup, listSavedBackups, readBackupStatus, saveBackupCopy, writeBackupStatus, type AutoBackupStatus } from "./service";

const PREFIX = "terjadwal-";
/** Archives are built in memory: above this, media files are left out. */
const MAX_MEDIA_BYTES = 150 * 1024 ** 2;
/** Most mail servers refuse messages above 20–25 MB, and base64 adds a third. */
const MAX_EMAIL_BYTES = 14 * 1024 ** 2;
const RETRY_MS = 60 * 60_000;

const g = globalThis as unknown as { __cmsAutoBackup?: Set<string> };
const running = (g.__cmsAutoBackup ??= new Set<string>());

/** Day number of the latest scheduled time that has passed, in the site's timezone. */
export function currentSlot(now: Date, timeZone: string, hour: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, Number(p.value)]),
  );
  const day = Date.UTC(parts.year, parts.month - 1, parts.day) / 86400_000;
  return parts.hour >= hour ? day : day - 1;
}

export function isDue(cfg: Settings["backup"], timeZone: string, status: AutoBackupStatus | null, now = new Date()) {
  if (!cfg.enabled) return false;
  if (status && now.getTime() - Date.parse(status.startedAt) < RETRY_MS) return false;
  if (status?.lastSlot == null) return true;
  return currentSlot(now, timeZone, cfg.hour) - status.lastSlot >= (cfg.frequency === "weekly" ? 7 : 1);
}

export type AutoBackupResult = { ok: true; name: string; warnings: string[] } | { ok: false; error: string };

/** Makes one backup now, prunes old ones and emails a copy when configured. */
export async function runAutoBackup(siteId: string, userId: string | null = null): Promise<AutoBackupResult> {
  if (running.has(siteId)) return { ok: false, error: "Backup lain masih berjalan. Coba lagi sebentar." };
  running.add(siteId);
  const previous = await readBackupStatus(siteId);
  const status: AutoBackupStatus = { startedAt: new Date().toISOString(), finishedAt: null, lastSlot: previous?.lastSlot ?? null, lastOkAt: previous?.lastOkAt ?? null, error: null, warnings: [] };
  try {
    const settings = await getSettings(siteId);
    const cfg = settings.backup;
    await writeBackupStatus(siteId, status);

    const crashed = !!previous && !previous.finishedAt;
    if (cfg.includeMedia && crashed) status.warnings.push("Percobaan sebelumnya terhenti di tengah jalan (biasanya memori hosting tidak cukup), jadi backup ini tanpa file media.");
    const backup = await createBackup(siteId, { includeMedia: cfg.includeMedia && !crashed, maxMediaBytes: MAX_MEDIA_BYTES });
    if (backup.mediaSkipped) status.warnings.push("File media melebihi 150 MB, jadi tidak disertakan. Cadangkan folder upload lewat hosting.");

    const name = backup.filename.replace(/^backup-/, PREFIX);
    await saveBackupCopy(siteId, name, backup.bytes);
    const old = (await listSavedBackups(siteId)).filter((b) => b.name.startsWith(PREFIX) && b.name !== name);
    for (const b of old.slice(Math.max(0, cfg.keep - 1))) await deleteSavedBackup(siteId, b.name);

    if (cfg.emailTo) {
      const copy = backup.manifest.includesMedia ? await createBackup(siteId, { includeMedia: false }) : backup;
      if (copy.bytes.length > MAX_EMAIL_BYTES) status.warnings.push("Salinan email tidak dikirim karena ukurannya terlalu besar. Unduh backup secara manual.");
      else {
        const { html, text } = emailTemplate({
          siteName: settings.general.siteName,
          heading: "Backup otomatis website",
          paragraphs: ["Terlampir backup data website (tanpa file gambar). Untuk memulihkannya, buka Sistem → Backup & Restore di dashboard."],
          footer: "File ini berisi data pribadi seperti email penulis, komentator, dan pelanggan. Simpan di tempat aman dan jangan diteruskan.",
        });
        const sent = await sendMail(siteId, { to: cfg.emailTo, subject: `Backup ${settings.general.siteName}`, text, html, attachments: [{ filename: copy.filename, content: Buffer.from(copy.bytes), contentType: "application/zip" }] });
        if (!sent.ok) status.warnings.push(`Salinan email gagal dikirim: ${sent.error}`);
      }
    }

    status.lastSlot = currentSlot(new Date(), settings.general.timezone, cfg.hour);
    status.lastOkAt = new Date().toISOString();
    await logActivity({ siteId, userId, action: "backup.created", summary: `Backup otomatis ${name} dibuat`, meta: { counts: backup.manifest.counts, files: backup.manifest.files.length, warnings: status.warnings } });
    return { ok: true, name, warnings: status.warnings };
  } catch (e) {
    status.error = e instanceof Error ? e.message.slice(0, 300) : String(e);
    console.error("[backup] otomatis gagal:", status.error);
    // Retried hourly: only the first failure in a row notifies.
    if (!previous?.error) {
      await logActivity({ siteId, userId, action: "backup.failed", summary: "Backup otomatis gagal", meta: { error: status.error } });
      await notify({ siteId, to: { permission: "settings.manage" }, category: "system", type: "backup.failed", title: "Backup otomatis gagal", body: status.error, url: "/admin/backup" });
    }
    return { ok: false, error: `Backup gagal: ${status.error}` };
  } finally {
    status.finishedAt = new Date().toISOString();
    await writeBackupStatus(siteId, status).catch(() => undefined);
    running.delete(siteId);
  }
}

/** Sites whose scheduled backup is due now. */
export async function dueBackups() {
  const due: string[] = [];
  for (const { id } of await db.select({ id: sites.id }).from(sites).where(isNull(sites.deletedAt))) {
    const s = await getSettings(id);
    if (!running.has(id) && isDue(s.backup, s.general.timezone, await readBackupStatus(id))) due.push(id);
  }
  return due;
}
