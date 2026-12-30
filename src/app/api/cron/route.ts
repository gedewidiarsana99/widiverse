/**
 * GET|POST /api/cron — runs the periodic jobs (src/modules/cron/service.ts).
 * Call it every 5 minutes from the host's cron with the token shown in
 * Admin → Pengaturan → Tugas terjadwal, as `?token=` or `Authorization: Bearer`.
 */
import { after } from "next/server";
import { checkCronToken, runCron } from "@/modules/cron/service";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function handle(req: Request) {
  const url = new URL(req.url);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!checkCronToken(bearer ?? url.searchParams.get("token"))) return Response.json({ error: "Token tidak valid." }, { status: 401 });
  const report = await runCron((task) => after(task));
  return Response.json(report ?? { skipped: "Masih berjalan" }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
