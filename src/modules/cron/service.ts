/**
 * Periodic jobs, run by GET/POST /api/cron (called every few minutes by the
 * hosting's cron, e.g. cPanel → Cron Jobs):
 *
 * 1. Scheduled posts and pages whose date has passed become "published", and
 *    what normally happens on publish runs now: webhooks, the newsletter
 *    announcement and emptying the public cache. (They are already visible on
 *    the site from their date onwards; this makes the side effects happen.)
 * 2. Newsletter campaigns stuck in "sending" (the server restarted mid-way)
 *    are resumed.
 * 3. Automatic backups that are due (src/modules/backup/auto.ts).
 * 4. The weekly broken-link scan (src/modules/links/service.ts).
 */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { newsletterCampaigns, pages, posts } from "@/db/schema";
import { dispatchWebhook } from "@/lib/webhooks";
import { logActivity } from "@/lib/activity";
import { revalidatePublic } from "@/lib/public-cache";
import { claimDueScans, scanLinks } from "@/modules/links/service";
import { dueBackups, runAutoBackup } from "@/modules/backup/auto";
import { announcePost, isRunning, runCampaign } from "@/modules/newsletter/service";

/** The token cron must send. CRON_SECRET if set, otherwise derived from AUTH_SECRET. */
export function cronToken() {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  return createHmac("sha256", process.env.AUTH_SECRET ?? "dev").update("cms-cron-v1").digest("base64url").slice(0, 32);
}

export function checkCronToken(given: string | null | undefined) {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(cronToken());
  return a.length === b.length && timingSafeEqual(a, b);
}

export type CronReport = { at: string; publishedPosts: number; publishedPages: number; resumedCampaigns: number; startedBackups: number; ms: number };

const state = globalThis as unknown as { __cmsCron?: { running: boolean; last: CronReport | null } };
state.__cmsCron ??= { running: false, last: null };
export const lastCronRun = () => state.__cmsCron!.last;

/** Runs all jobs once. Background work (sending, webhooks) is handed to `defer`. */
export async function runCron(defer: (task: () => Promise<unknown>) => void): Promise<CronReport | null> {
  const s = state.__cmsCron!;
  if (s.running) return null;
  s.running = true;
  const started = Date.now();
  try {
    const now = sql`now()`;
    const duePosts = await db
      .update(posts)
      .set({ status: "published", updatedAt: new Date() })
      .where(and(eq(posts.status, "scheduled"), lte(posts.publishedAt, now)))
      .returning({ id: posts.id, siteId: posts.siteId, title: posts.title, slug: posts.slug, publishedAt: posts.publishedAt });
    const duePages = await db
      .update(pages)
      .set({ status: "published", updatedAt: new Date() })
      .where(and(eq(pages.status, "scheduled"), lte(pages.publishedAt, now)))
      .returning({ id: pages.id, siteId: pages.siteId, title: pages.title, slug: pages.slug });

    for (const p of duePosts) {
      await logActivity({ siteId: p.siteId, userId: null, action: "post.published", entityType: "post", entityId: p.id, summary: `Artikel terjadwal “${p.title}” terbit` });
      defer(() => dispatchWebhook(p.siteId, "post.published", { id: p.id, title: p.title, slug: p.slug, status: "published", publishedAt: p.publishedAt?.toISOString() ?? null }));
      defer(() => announcePost(p.siteId, p.id));
    }
    for (const p of duePages) {
      await logActivity({ siteId: p.siteId, userId: null, action: "page.published", entityType: "page", entityId: p.id, summary: `Halaman terjadwal “${p.title}” terbit` });
      defer(() => dispatchWebhook(p.siteId, "page.published", { id: p.id, title: p.title, slug: p.slug, status: "published" }));
    }
    if (duePosts.length || duePages.length) revalidatePublic();

    const stalled = await db.select({ id: newsletterCampaigns.id, siteId: newsletterCampaigns.siteId }).from(newsletterCampaigns).where(eq(newsletterCampaigns.status, "sending"));
    const resume = stalled.filter((c) => !isRunning(c.id));
    for (const c of resume) defer(() => runCampaign(c.siteId, c.id));

    // One after another: each archive is built in memory. Trouble here must not fail the other jobs.
    const backups = await dueBackups().catch((e) => { console.error("[cron] backup dilewati", e); return [] as string[]; });
    if (backups.length) defer(async () => { for (const siteId of backups) await runAutoBackup(siteId); });

    const scans = await claimDueScans().catch((e) => { console.error("[cron] pemeriksaan tautan dilewati", e); return [] as string[]; });
    for (const siteId of scans) defer(() => scanLinks(siteId).catch((e) => console.error("[links] pemeriksaan gagal", e)));

    s.last = { at: new Date().toISOString(), publishedPosts: duePosts.length, publishedPages: duePages.length, resumedCampaigns: resume.length, startedBackups: backups.length, ms: Date.now() - started };
    return s.last;
  } finally {
    s.running = false;
  }
}
