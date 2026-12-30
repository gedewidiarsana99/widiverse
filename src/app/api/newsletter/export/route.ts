/** CSV export of newsletter subscribers (newsletter.manage). */
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { subscribers } from "@/db/schema";
import { getAdminContext } from "@/lib/rbac";

const cell = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString() : v == null ? "" : String(v);
  // Quote, and neutralise spreadsheet formulas.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export async function GET() {
  const ctx = await getAdminContext();
  if (!ctx?.can("newsletter.manage")) return new Response("Tidak diizinkan.", { status: 403 });
  const rows = await db.select().from(subscribers).where(eq(subscribers.siteId, ctx.site.id)).orderBy(asc(subscribers.createdAt));
  const lines = [["email", "status", "terdaftar", "dikonfirmasi", "berhenti"].join(","), ...rows.map((r) => [r.email, r.status, r.createdAt, r.confirmedAt, r.unsubscribedAt].map(cell).join(","))];
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="pelanggan-newsletter-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
