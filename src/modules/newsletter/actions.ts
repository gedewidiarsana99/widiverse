"use server";
/** Admin newsletter actions (newsletter.manage). */
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { newsletterCampaigns, subscribers } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { sanitizeContent } from "@/lib/sanitize";
import { getSettings } from "@/lib/settings";
import { getPublicBaseUrl } from "@/lib/site-url";
import { sendMail } from "@/lib/mail";
import type { ActionResult } from "@/lib/utils";
import { isRunning, newsletterEmail, newToken, postCampaignContent, runCampaign, startCampaign } from "./service";

function fail(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Isian tidak valid" };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan pada server." };
}
const done = () => revalidatePath("/admin/newsletter");

const campaignSchema = z.object({
  id: z.uuid().optional(),
  subject: z.string().trim().min(1, "Subjek wajib diisi").max(200),
  content: z.string().max(500_000),
});

export async function saveCampaignAction(input: z.input<typeof campaignSchema>): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await assertPermission("newsletter.manage");
    const v = campaignSchema.parse(input);
    const values = { subject: v.subject, content: sanitizeContent(v.content) };
    if (v.id) {
      const [c] = await db.update(newsletterCampaigns).set(values).where(and(eq(newsletterCampaigns.id, v.id), eq(newsletterCampaigns.siteId, ctx.site.id), eq(newsletterCampaigns.status, "draft"))).returning({ id: newsletterCampaigns.id });
      if (!c) return { ok: false, error: "Kampanye tidak ditemukan atau sudah dikirim." };
      done();
      return { ok: true, data: { id: c.id }, message: "Draf disimpan" };
    }
    const [c] = await db.insert(newsletterCampaigns).values({ ...values, siteId: ctx.site.id, createdBy: ctx.user.id }).returning({ id: newsletterCampaigns.id });
    done();
    return { ok: true, data: { id: c.id }, message: "Draf disimpan" };
  } catch (e) {
    return fail(e);
  }
}

/** Starts a draft with the content of a published post. */
export async function campaignFromPostAction(postId: string): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await assertPermission("newsletter.manage");
    const content = await postCampaignContent(ctx.site.id, z.uuid().parse(postId));
    if (!content) return { ok: false, error: "Artikel tidak ditemukan" };
    const [c] = await db.insert(newsletterCampaigns).values({ siteId: ctx.site.id, postId, subject: content.subject, content: content.html, createdBy: ctx.user.id }).returning({ id: newsletterCampaigns.id });
    done();
    return { ok: true, data: { id: c.id } };
  } catch (e) {
    return fail(e);
  }
}

export async function sendTestCampaignAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("newsletter.manage");
    const [c] = await db.select().from(newsletterCampaigns).where(and(eq(newsletterCampaigns.id, z.uuid().parse(id)), eq(newsletterCampaigns.siteId, ctx.site.id)));
    if (!c) return { ok: false, error: "Kampanye tidak ditemukan" };
    const s = await getSettings(ctx.site.id);
    const base = (await getPublicBaseUrl(ctx.site.id)).replace(/\/$/, "");
    const { html, text } = newsletterEmail({ siteName: s.general.siteName, base, subject: c.subject, html: c.content, unsubscribeUrl: `${base}/newsletter` });
    const r = await sendMail(ctx.site.id, { to: ctx.user.email, subject: `[Uji] ${c.subject}`, html, text });
    return r.ok ? { ok: true, message: `Email uji dikirim ke ${ctx.user.email}` } : { ok: false, error: r.error };
  } catch (e) {
    return fail(e);
  }
}

export async function sendCampaignAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("newsletter.manage");
    const [c] = await db.select().from(newsletterCampaigns).where(and(eq(newsletterCampaigns.id, z.uuid().parse(id)), eq(newsletterCampaigns.siteId, ctx.site.id)));
    if (!c || c.status !== "draft") return { ok: false, error: "Kampanye tidak ditemukan atau sudah dikirim." };
    const siteId = ctx.site.id;
    after(() => startCampaign(siteId, c.id));
    await logActivity({ siteId, userId: ctx.user.id, action: "newsletter.sent", entityType: "campaign", entityId: c.id, summary: `Mengirim newsletter “${c.subject}”` });
    done();
    return { ok: true, message: "Pengiriman dimulai. Kemajuan tampil di daftar kampanye." };
  } catch (e) {
    return fail(e);
  }
}

/** Resumes a campaign whose sending stopped (e.g. the server restarted). */
export async function resumeCampaignAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("newsletter.manage");
    const [c] = await db.select().from(newsletterCampaigns).where(and(eq(newsletterCampaigns.id, z.uuid().parse(id)), eq(newsletterCampaigns.siteId, ctx.site.id)));
    if (!c || c.status !== "sending") return { ok: false, error: "Kampanye ini tidak sedang dikirim." };
    if (isRunning(c.id)) return { ok: true, message: "Masih berjalan." };
    const siteId = ctx.site.id;
    after(() => runCampaign(siteId, c.id));
    return { ok: true, message: "Pengiriman dilanjutkan." };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCampaignAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("newsletter.manage");
    const [c] = await db.select({ id: newsletterCampaigns.id, status: newsletterCampaigns.status }).from(newsletterCampaigns).where(and(eq(newsletterCampaigns.id, z.uuid().parse(id)), eq(newsletterCampaigns.siteId, ctx.site.id)));
    if (!c) return { ok: false, error: "Kampanye tidak ditemukan" };
    if (isRunning(c.id)) return { ok: false, error: "Kampanye sedang dikirim; tunggu sampai selesai." };
    await db.delete(newsletterCampaigns).where(eq(newsletterCampaigns.id, c.id));
    done();
    return { ok: true, message: "Kampanye dihapus" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteSubscribersAction(ids: string[]): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("newsletter.manage");
    const list = z.array(z.uuid()).min(1).max(500).parse(ids);
    const rows = await db.delete(subscribers).where(and(eq(subscribers.siteId, ctx.site.id), inArray(subscribers.id, list))).returning({ id: subscribers.id });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "newsletter.subscribers_deleted", summary: `Menghapus ${rows.length} pelanggan newsletter` });
    done();
    return { ok: true, message: `${rows.length} pelanggan dihapus` };
  } catch (e) {
    return fail(e);
  }
}

/** Adds subscribers by hand (already confirmed elsewhere, e.g. an old list). */
export async function importSubscribersAction(raw: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("newsletter.manage");
    const emails = [...new Set(raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
    if (emails.length > 5000) return { ok: false, error: "Maksimal 5.000 email sekali impor." };
    const valid = emails.filter((e) => z.email().max(200).safeParse(e).success);
    if (!valid.length) return { ok: false, error: "Tidak ada email yang valid." };
    const now = new Date();
    for (let i = 0; i < valid.length; i += 500) {
      await db.insert(subscribers).values(valid.slice(i, i + 500).map((email) => ({ siteId: ctx.site.id, email, token: newToken(), status: "active", confirmedAt: now }))).onConflictDoNothing();
    }
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "newsletter.imported", summary: `Mengimpor ${valid.length} email ke newsletter` });
    done();
    return { ok: true, message: `${valid.length} email diproses${emails.length > valid.length ? `, ${emails.length - valid.length} tidak valid dilewati` : ""}. Email yang sudah ada tidak diubah.` };
  } catch (e) {
    return fail(e);
  }
}
