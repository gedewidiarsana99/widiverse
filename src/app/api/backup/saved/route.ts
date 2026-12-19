/** GET ?name= downloads, DELETE ?name= removes a backup copy kept on the server. */
import { deleteSavedBackup, readSavedBackup } from "@/modules/backup/service";
import { getBackupContext, json } from "@/modules/backup/access";

export const dynamic = "force-dynamic";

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
