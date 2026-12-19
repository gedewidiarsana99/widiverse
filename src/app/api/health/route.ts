/** Health check for Docker, uptime monitors and load balancers: GET /api/health */
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, db: "up", ms: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[cms] health check failed:", e);
    const detail = process.env.NODE_ENV === "production" ? undefined : String((e as { cause?: unknown }).cause ?? e);
    return Response.json({ ok: false, db: "down", detail }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
