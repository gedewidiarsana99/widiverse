"use server";
/**
 * Contact form (pages with the "Kontak" template): public submission with the
 * shared spam checks, an email to the site, an in-app notification for members
 * with `messages.manage`, and the admin inbox actions.
 */
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { headers } from "next/headers";
import { and, eq, gt, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contactMessages } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import { plainText } from "@/lib/sanitize";
import { logActivity } from "@/lib/activity";
import { blocked, checkFormToken, countLinks, hasLink, tokenError, turnstileOn, verifyTurnstile } from "@/lib/antispam";
import type { ActionResult } from "@/lib/utils";

const schema = z.object({
  name: z.string().trim().min(2, "Nama terlalu pendek").max(80),
  email: z.email("Email tidak valid").max(200),
  subject: z.string().trim().max(150).optional().default(""),
  message: z.string().trim().min(10, "Pesan terlalu pendek (minimal 10 karakter)").max(5000, "Pesan terlalu panjang"),
  company: z.string().max(0).optional(), // honeypot – must stay empty
  _t: z.string().max(200).optional(),
  "cf-turnstile-response": z.string().max(4000).optional(),
});

async function emailSite(siteId: string, to: string, m: { id: string; name: string; email: string; subject: string; message: string }) {
  const { mailConfigured, sendMail, emailTemplate } = await import("@/lib/mail");
  if (process.env.NODE_ENV === "production" && !(await mailConfigured(siteId))) return;
  const { getPublicBaseUrl } = await import("@/lib/site-url");
  const { adminUrl } = await import("@/lib/admin-path");
  const s = await getSettings(siteId);
  const base = await getPublicBaseUrl(siteId);
  const { html, text } = emailTemplate({
    siteName: s.general.siteName,
    heading: m.subject ? `Pesan baru: ${m.subject}` : "Pesan baru dari form kontak",
    paragraphs: [`Dari: ${m.name} <${m.email}>`, "Balas email ini untuk menjawab langsung ke pengirim."],
    quote: m.message,
    button: { label: "Buka kotak pesan", url: `${base}${adminUrl("/admin/messages")}` },
    footer: "Dikirim lewat form kontak website. Penerima email ini diatur di Pengaturan → Form Kontak.",
  });
  await sendMail(siteId, { to, subject: `[Kontak] ${m.subject || `Pesan dari ${m.name}`}`, text, html, replyTo: m.email });
}

export async function submitContactAction(_: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  const v = parsed.data;
  const site = await getPublicSite();
  if (!site) return { ok: false, error: "Situs tidak ditemukan" };
  const settings = await getSettings(site.id);
  if (!settings.contact.enabled) return { ok: false, error: "Form kontak sedang dinonaktifkan." };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`contact:${ip}`, 3, 10 * 60_000)).ok) return { ok: false, error: "Terlalu banyak pesan. Coba lagi dalam 10 menit." };

  const anti = settings.antispam;
  const tok = checkFormToken("contact", v._t, anti.minSeconds);
  if (tok === "expired" || tok === "invalid") return { ok: false, error: tokenError[tok] };
  if (turnstileOn(anti, "contact") && !(await verifyTurnstile(anti.turnstileSecretKey, v["cf-turnstile-response"], ip))) {
    return { ok: false, error: "Verifikasi anti-robot gagal. Centang kotak verifikasi lalu kirim lagi." };
  }

  const name = plainText(v.name);
  const email = v.email.toLowerCase();
  const subject = plainText(v.subject);
  const message = plainText(v.message);

  if (anti.blockDuplicates) {
    const [dup] = await db
      .select({ id: contactMessages.id })
      .from(contactMessages)
      .where(and(eq(contactMessages.siteId, site.id), eq(contactMessages.message, message), gt(contactMessages.createdAt, new Date(Date.now() - 86400_000)), or(eq(contactMessages.ip, ip), eq(contactMessages.email, email))))
      .limit(1);
    if (dup) return { ok: false, error: "Pesan yang sama sudah Anda kirim. Kami akan segera membalas." };
  }

  const spam = !!v.company || tok === "too_fast" || hasLink(name) || countLinks(`${subject} ${message}`) > anti.maxLinks || blocked(settings.comments.blocklist, name, email, subject, message, ip);
  const [row] = await db
    .insert(contactMessages)
    .values({ siteId: site.id, name, email, subject: subject || null, message, status: spam ? "spam" : "new", ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null })
    .returning({ id: contactMessages.id });

  if (!spam) {
    const to = settings.contact.notifyEmail || settings.general.contactEmail;
    after(async () => {
      if (to) await emailSite(site.id, to, { id: row.id, name, email, subject, message }).catch((e) => console.error("[mail] email form kontak gagal", e));
      const { notify } = await import("@/modules/notifications/service");
      await notify({ siteId: site.id, to: { permission: "messages.manage" }, category: "messages", type: "contact.new", title: `Pesan baru dari ${name}`, body: subject || message.slice(0, 160), url: "/admin/messages" });
      const { dispatchWebhook } = await import("@/lib/webhooks");
      await dispatchWebhook(site.id, "contact.received", { id: row.id, name, email, subject: subject || null, message });
    });
  }
  revalidatePath("/admin/messages");
  // Spam gets the same answer, so bots learn nothing.
  return { ok: true, message: settings.contact.successMessage };
}

/* ---------------- admin inbox ---------------- */

export type MessageStatus = "new" | "read" | "archived" | "spam";

export async function setMessagesStatusAction(ids: string[], action: MessageStatus | "delete"): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("messages.manage");
    const clean = z.array(z.uuid()).max(200).parse(ids);
    if (!clean.length) return { ok: false, error: "Tidak ada pesan dipilih" };
    const scope = and(eq(contactMessages.siteId, ctx.site.id), inArray(contactMessages.id, clean));
    if (action === "delete") await db.delete(contactMessages).where(scope);
    else await db.update(contactMessages).set({ status: z.enum(["new", "read", "archived", "spam"]).parse(action) }).where(scope);
    if (action === "delete" || action === "spam") await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: `contact.${action}`, entityType: "contact_message", summary: `${action === "delete" ? "Menghapus" : "Menandai spam"} ${clean.length} pesan kontak` });
    revalidatePath("/admin/messages");
    revalidatePath("/admin", "layout");
    return { ok: true, message: action === "delete" ? "Pesan dihapus" : "Status pesan diperbarui" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal" };
  }
}
