"use server";
/** Public newsletter actions: subscribe (double opt-in), confirm and unsubscribe. */
import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { subscribers } from "@/db/schema";
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import { checkFormToken, tokenError } from "@/lib/antispam";
import { emailTemplate, sendMail } from "@/lib/mail";
import { getPublicBaseUrl } from "@/lib/site-url";
import type { ActionResult } from "@/lib/utils";
import { newToken } from "./service";

const schema = z.object({
  email: z.email("Email tidak valid").max(200),
  company: z.string().max(0).optional(), // honeypot
  _t: z.string().max(200).optional(),
});

const DONE = "Hampir selesai! Kami mengirim email konfirmasi. Klik tautan di dalamnya untuk mulai berlangganan.";

export async function subscribeAction(_: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  const site = await getPublicSite();
  if (!site) return { ok: false, error: "Situs tidak ditemukan" };
  const s = await getSettings(site.id);
  if (!s.newsletter.enabled) return { ok: false, error: "Newsletter sedang tidak aktif." };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`subscribe:${ip}`, 5, 10 * 60_000)).ok) return { ok: false, error: "Terlalu banyak percobaan. Coba lagi dalam 10 menit." };
  const tok = checkFormToken("newsletter", parsed.data._t, 2);
  if (tok === "expired" || tok === "invalid") return { ok: false, error: tokenError[tok] };
  // Bots get the same answer and nothing is stored.
  if (tok === "too_fast" || parsed.data.company) return { ok: true, message: DONE };

  const email = parsed.data.email.toLowerCase().trim();
  const [existing] = await db.select().from(subscribers).where(and(eq(subscribers.siteId, site.id), eq(subscribers.email, email)));
  // Already subscribed: answer the same way, so the form does not reveal who is on the list.
  if (existing?.status === "active") return { ok: true, message: DONE };
  if (!(await rateLimit(`subscribe-mail:${site.id}:${email}`, 3, 60 * 60_000)).ok) return { ok: true, message: DONE };

  const token = newToken();
  if (existing) await db.update(subscribers).set({ status: "pending", token, ip, unsubscribedAt: null }).where(eq(subscribers.id, existing.id));
  else await db.insert(subscribers).values({ siteId: site.id, email, token, ip });

  const base = (await getPublicBaseUrl(site.id)).replace(/\/$/, "");
  const { html, text } = emailTemplate({
    siteName: s.general.siteName,
    heading: "Konfirmasi langganan Anda",
    paragraphs: [`Seseorang (semoga Anda) mendaftarkan email ini ke newsletter ${s.general.siteName}.`, "Klik tombol di bawah untuk mengonfirmasi. Jika bukan Anda, abaikan saja email ini; Anda tidak akan menerima apa pun."],
    button: { label: "Ya, saya ingin berlangganan", url: `${base}/newsletter/konfirmasi?token=${token}` },
  });
  const r = await sendMail(site.id, { to: email, subject: `Konfirmasi langganan ${s.general.siteName}`, html, text });
  if (!r.ok) return { ok: false, error: "Email konfirmasi gagal dikirim. Coba lagi nanti." };
  return { ok: true, message: DONE };
}

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{20,64}$/);

async function bySiteToken(token: string) {
  const site = await getPublicSite();
  if (!site || !tokenSchema.safeParse(token).success) return null;
  const [sub] = await db.select().from(subscribers).where(and(eq(subscribers.siteId, site.id), eq(subscribers.token, token)));
  return sub ?? null;
}

/** Confirmation is a button press (POST), so link scanners in mailboxes cannot confirm by opening the link. */
export async function confirmSubscriptionAction(token: string): Promise<ActionResult> {
  const sub = await bySiteToken(token);
  if (!sub) return { ok: false, error: "Tautan tidak valid atau sudah tidak berlaku." };
  if (sub.status !== "active") await db.update(subscribers).set({ status: "active", confirmedAt: new Date(), unsubscribedAt: null }).where(eq(subscribers.id, sub.id));
  return { ok: true, message: "Terima kasih! Langganan Anda sudah aktif." };
}

export async function unsubscribeAction(token: string): Promise<ActionResult> {
  const sub = await bySiteToken(token);
  if (!sub) return { ok: false, error: "Tautan tidak valid atau sudah tidak berlaku." };
  if (sub.status !== "unsubscribed") await db.update(subscribers).set({ status: "unsubscribed", unsubscribedAt: new Date() }).where(eq(subscribers.id, sub.id));
  return { ok: true, message: "Anda sudah berhenti berlangganan. Kami tidak akan mengirim newsletter lagi ke email ini." };
}
