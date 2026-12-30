/**
 * Newsletter sending. A campaign gets one delivery row per active subscriber
 * when it starts; `runCampaign` then sends the pending ones over the site's
 * SMTP in batches (settings.newsletter.batchSize, with batchDelaySeconds
 * between batches) so shared-hosting SMTP limits are respected. It runs in
 * `after()`; if the server restarts mid-way, "Lanjutkan" in the admin picks
 * up the remaining deliveries.
 */
import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { media, newsletterCampaigns, newsletterDeliveries, posts, subscribers } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { getPublicBaseUrl } from "@/lib/site-url";
import { postPath } from "@/lib/permalink";
import { sendMail } from "@/lib/mail";
import { stripHtml, truncate } from "@/lib/utils";

export const newToken = () => randomBytes(24).toString("base64url");

// Shared through globalThis: route handlers and server actions may load separate copies of this module.
const g = globalThis as unknown as { __cmsNewsletterRunning?: Set<string> };
const running = (g.__cmsNewsletterRunning ??= new Set<string>());
export const isRunning = (campaignId: string) => running.has(campaignId);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const abs = (base: string, html: string) => html.replace(/(src|href)="\/(?!\/)/g, `$1="${base}/`);

/** Email-client-safe wrapper around campaign HTML, with the unsubscribe link. */
export function newsletterEmail(opts: { siteName: string; base: string; subject: string; html: string; unsubscribeUrl: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;padding:28px">
<tr><td style="font-size:13px;color:#71717a;padding-bottom:16px"><a href="${esc(opts.base)}" style="color:#71717a;text-decoration:none;font-weight:600">${esc(opts.siteName)}</a></td></tr>
<tr><td style="font-size:16px;line-height:1.65">${abs(opts.base, opts.html).replace(/<img /g, '<img style="max-width:100%;height:auto;border-radius:8px" ')}</td></tr>
<tr><td style="padding-top:24px;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a;line-height:1.6">
Anda menerima email ini karena berlangganan newsletter ${esc(opts.siteName)}.<br><a href="${esc(opts.unsubscribeUrl)}" style="color:#71717a">Berhenti berlangganan</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = `${stripHtml(opts.html)}\n\n—\nBerhenti berlangganan: ${opts.unsubscribeUrl}`;
  return { html, text };
}

/** HTML for a campaign announcing a post: image, title, excerpt and a button. */
export async function postCampaignContent(siteId: string, postId: string) {
  const [p] = await db.select({ post: posts, img: media.url }).from(posts).leftJoin(media, eq(media.id, posts.featuredImageId)).where(and(eq(posts.id, postId), eq(posts.siteId, siteId)));
  if (!p) return null;
  const s = await getSettings(siteId);
  const base = (await getPublicBaseUrl(siteId)).replace(/\/$/, "");
  const url = base + postPath(p.post, s.writing.permalinkStructure);
  const excerpt = p.post.excerpt || truncate(stripHtml(p.post.content), 300);
  const html = [
    p.img ? `<p><a href="${esc(url)}"><img src="${esc(p.img)}" alt=""></a></p>` : "",
    `<h1 style="font-size:24px;line-height:1.3;margin:0 0 12px"><a href="${esc(url)}" style="color:#18181b;text-decoration:none">${esc(p.post.title)}</a></h1>`,
    `<p>${esc(excerpt)}</p>`,
    `<p style="margin-top:20px"><a href="${esc(url)}" style="display:inline-block;background:#18181b;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Baca selengkapnya</a></p>`,
  ].join("");
  return { subject: p.post.title, html };
}

/** Queues a delivery for every active subscriber and starts sending. */
export async function startCampaign(siteId: string, campaignId: string) {
  const [c] = await db.select().from(newsletterCampaigns).where(and(eq(newsletterCampaigns.id, campaignId), eq(newsletterCampaigns.siteId, siteId)));
  if (!c || c.status !== "draft") return;
  await db.transaction(async (tx) => {
    await tx.execute(sql`insert into newsletter_deliveries (campaign_id, subscriber_id)
      select ${campaignId}, id from subscribers where site_id = ${siteId} and status = 'active' on conflict do nothing`);
    const [{ n }] = await tx.select({ n: count() }).from(newsletterDeliveries).where(eq(newsletterDeliveries.campaignId, campaignId));
    await tx.update(newsletterCampaigns).set({ status: n ? "sending" : "sent", total: n, startedAt: new Date(), finishedAt: n ? null : new Date() }).where(eq(newsletterCampaigns.id, campaignId));
  });
  await runCampaign(siteId, campaignId);
}

/** Sends the pending deliveries of a campaign in batches. Safe to call again. */
export async function runCampaign(siteId: string, campaignId: string) {
  if (running.has(campaignId)) return;
  running.add(campaignId);
  try {
    const s = await getSettings(siteId);
    const base = (await getPublicBaseUrl(siteId)).replace(/\/$/, "");
    for (;;) {
      const [c] = await db.select().from(newsletterCampaigns).where(eq(newsletterCampaigns.id, campaignId));
      if (!c || c.status !== "sending") return;
      const batch = await db
        .select({ subscriberId: subscribers.id, email: subscribers.email, token: subscribers.token, status: subscribers.status })
        .from(newsletterDeliveries)
        .innerJoin(subscribers, eq(subscribers.id, newsletterDeliveries.subscriberId))
        .where(and(eq(newsletterDeliveries.campaignId, campaignId), eq(newsletterDeliveries.status, "pending")))
        .limit(s.newsletter.batchSize);
      if (!batch.length) {
        await db.update(newsletterCampaigns).set({ status: "sent", finishedAt: new Date() }).where(eq(newsletterCampaigns.id, campaignId));
        return;
      }
      for (const b of batch) {
        let status = "sent";
        let error: string | null = null;
        if (b.status !== "active") {
          status = "failed";
          error = "Sudah berhenti berlangganan";
        } else {
          const unsubscribeUrl = `${base}/newsletter/berhenti?token=${b.token}`;
          const { html, text } = newsletterEmail({ siteName: s.general.siteName, base, subject: c.subject, html: c.content, unsubscribeUrl });
          const r = await sendMail(siteId, {
            to: b.email, subject: c.subject, html, text,
            headers: { "List-Unsubscribe": `<${base}/api/newsletter/unsubscribe?token=${b.token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
          });
          if (!r.ok) { status = "failed"; error = r.error.slice(0, 300); }
        }
        await db.update(newsletterDeliveries).set({ status, error, sentAt: new Date() }).where(and(eq(newsletterDeliveries.campaignId, campaignId), eq(newsletterDeliveries.subscriberId, b.subscriberId)));
        await db.update(newsletterCampaigns).set(status === "sent" ? { sent: sql`${newsletterCampaigns.sent} + 1` } : { failed: sql`${newsletterCampaigns.failed} + 1` }).where(eq(newsletterCampaigns.id, campaignId));
      }
      if (s.newsletter.batchDelaySeconds) await new Promise((r) => setTimeout(r, s.newsletter.batchDelaySeconds * 1000));
    }
  } catch (e) {
    console.error("[newsletter] pengiriman berhenti", e);
  } finally {
    running.delete(campaignId);
  }
}

/** Called after a post is published for the first time (settings.newsletter.sendOnPublish). */
export async function announcePost(siteId: string, postId: string) {
  try {
    const s = await getSettings(siteId);
    if (!s.newsletter.enabled || !s.newsletter.sendOnPublish) return;
    const [dup] = await db.select({ id: newsletterCampaigns.id }).from(newsletterCampaigns).where(and(eq(newsletterCampaigns.siteId, siteId), eq(newsletterCampaigns.postId, postId)));
    if (dup) return;
    // Translations are not announced again: subscribers get the main-language version once.
    const [post] = await db.select({ language: posts.language }).from(posts).where(and(eq(posts.id, postId), eq(posts.siteId, siteId)));
    if (!post || (s.languages.enabled && post.language && post.language !== (s.general.language || "id"))) return;
    const [{ n }] = await db.select({ n: count() }).from(subscribers).where(and(eq(subscribers.siteId, siteId), eq(subscribers.status, "active")));
    if (!n) return;
    const content = await postCampaignContent(siteId, postId);
    if (!content) return;
    const [c] = await db.insert(newsletterCampaigns).values({ siteId, postId, subject: content.subject, content: content.html }).returning({ id: newsletterCampaigns.id });
    await startCampaign(siteId, c.id);
  } catch (e) {
    console.error("[newsletter] gagal mengumumkan artikel", e);
  }
}
