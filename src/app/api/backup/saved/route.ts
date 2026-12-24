/** GET ?name= downloads, DELETE ?name= removes a backup copy kept on the server; POST makes one now. */
import { deleteSavedBackup, readSavedBackup } from "@/modules/backup/service";
import { runAutoBackup } from "@/modules/backup/auto";
import { getBackupContext, json } from "@/modules/backup/access";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST() {
  const ctx = await getBackupContext();
  if (!ctx) return json({ error: "Tidak diizinkan." }, 403);
  const r = await runAutoBackup(ctx.site.id, ctx.user.id);
  return r.ok ? json(r) : json({ error: r.error }, 500);
}

export async function GET(req: Request) {
  const ctx = await getBackupContext();
  if (!ctx) return json({ error: "Tidak diizinkan." }, 403);
  const name = new URL(req.url).searchParams.get("name") ?? "";
  const body = await readSavedBackup(ctx.site.id, name);
  if (!body) return json({ error: "Tidak ditemukan." }, 404);
  return new Response(new Blob([body as BlobPart]), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
}

export async function DELETE(req: Request) {
  const ctx = await getBackupContext();
  if (!ctx) return json({ error: "Tidak diizinkan." }, 403);
  await deleteSavedBackup(ctx.site.id, new URL(req.url).searchParams.get("name") ?? "");
  return json({ ok: true });
}
