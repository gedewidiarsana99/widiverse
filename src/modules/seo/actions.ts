"use server";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { redirects } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import type { ActionResult } from "@/lib/utils";

const schema = z.object({
  id: z.uuid().optional(),
  source: z.string().trim().min(1).max(500).regex(/^\/[^\s]*$/, "Sumber harus diawali “/”").transform((s) => (s.length > 1 ? s.replace(/\/+$/, "") : s)),
  destination: z.string().trim().min(1).max(1000).refine((d) => d.startsWith("/") || /^https?:\/\//.test(d), "Tujuan harus path “/…” atau URL http(s)"),
  statusCode: z.coerce.number().refine((n) => [301, 302].includes(n), "Gunakan 301 atau 302"),
});

export async function saveRedirectAction(input: z.input<typeof schema>): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("seo.manage");
    const v = schema.parse(input);
    if (v.source === v.destination) return { ok: false, error: "Sumber dan tujuan tidak boleh sama" };
    const [dup] = await db.select({ id: redirects.id }).from(redirects).where(and(eq(redirects.siteId, ctx.site.id), eq(redirects.source, v.source), v.id ? ne(redirects.id, v.id) : undefined));
    if (dup) return { ok: false, error: "Redirect untuk sumber ini sudah ada" };
    if (v.id) await db.update(redirects).set({ source: v.source, destination: v.destination, statusCode: v.statusCode }).where(and(eq(redirects.id, v.id), eq(redirects.siteId, ctx.site.id)));
    else await db.insert(redirects).values({ siteId: ctx.site.id, source: v.source, destination: v.destination, statusCode: v.statusCode });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "redirect.saved", summary: `Redirect ${v.source} → ${v.destination} (${v.statusCode})` });
    revalidatePath("/admin/seo");
    return { ok: true, message: "Redirect disimpan" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : e instanceof z.ZodError ? e.issues[0].message : "Gagal" };
  }
}

export async function deleteRedirectAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("seo.manage");
    await db.delete(redirects).where(and(eq(redirects.id, id), eq(redirects.siteId, ctx.site.id)));
    revalidatePath("/admin/seo");
    return { ok: true, message: "Redirect dihapus" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal" };
  }
}
