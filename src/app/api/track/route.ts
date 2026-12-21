/**
 * Page-view beacon: increments daily views (+ unique visitor via cookie), the
 * post's view counter, and the analytics tables (views per path, and per
 * referrer, campaign, device, browser, OS and country).
 */
import { cookies } from "next/headers";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { pageViewsDaily, posts, siteStatsDaily, trafficDaily } from "@/db/schema";
import { getPublicSite } from "@/lib/tenant";
import { rateLimit } from "@/lib/rate-limit";
import { parseUserAgent } from "@/lib/user-agent";

type Beacon = { postId?: string | null; path?: string | null; ref?: string | null; utm?: string | null };

const clip = (v: string, n: number) => v.replace(/[\u0000-\u001f]/g, "").slice(0, n);

/** "google.com" from a referrer URL; null for internal or invalid ones. */
function referrerHost(ref: string | null | undefined, ownHost: string) {
  if (!ref) return "(langsung)";
  try {
    const u = new URL(ref);
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === ownHost.replace(/^www\./, "").toLowerCase()) return null; // internal navigation
    return clip(host, 120);
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const site = await getPublicSite();
  if (!site) return new Response(null, { status: 204 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`track:${ip}`, 120, 60_000)).ok) return new Response(null, { status: 204 });
  const ua = req.headers.get("user-agent") ?? "";
  if (/bot|crawler|spider|preview|headless/i.test(ua)) return new Response(null, { status: 204 });

  let b: Beacon = {};
  try { b = JSON.parse(await req.text()) as Beacon; } catch {}
  const postId = typeof b.postId === "string" ? b.postId : null;
  const jar = await cookies();
  const today = new Date().toISOString().slice(0, 10);
  const newVisitor = jar.get("cms_v")?.value !== today;
  await db
    .insert(siteStatsDaily)
    .values({ siteId: site.id, day: today, views: 1, visitors: newVisitor ? 1 : 0 })
    .onConflictDoUpdate({ target: [siteStatsDaily.siteId, siteStatsDaily.day], set: { views: sql`${siteStatsDaily.views} + 1`, visitors: sql`${siteStatsDaily.visitors} + ${newVisitor ? 1 : 0}` } });
  if (postId && /^[0-9a-f-]{36}$/i.test(postId)) await db.update(posts).set({ viewCount: sql`${posts.viewCount} + 1` }).where(and(eq(posts.id, postId), eq(posts.siteId, site.id)));

  // Analytics breakdowns.
  const path = typeof b.path === "string" && b.path.startsWith("/") ? clip(decodeURIComponentSafe(b.path), 300) : null;
  if (path) {
    await db.insert(pageViewsDaily).values({ siteId: site.id, day: today, path, views: 1 })
      .onConflictDoUpdate({ target: [pageViewsDaily.siteId, pageViewsDaily.day, pageViewsDaily.path], set: { views: sql`${pageViewsDaily.views} + 1` } });
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  const { browser, os, device } = parseUserAgent(ua);
  const country = (req.headers.get("cf-ipcountry") ?? req.headers.get("x-vercel-ip-country") ?? req.headers.get("x-country-code") ?? "").toUpperCase();
  const dims: [string, string | null][] = [
    ["referrer", referrerHost(b.ref, host.split(":")[0])],
    ["campaign", typeof b.utm === "string" && b.utm.trim() ? clip(b.utm.trim().toLowerCase(), 80) : null],
    ["device", device],
    ["browser", browser],
    ["os", os],
    ["country", /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null],
  ];
  const rows = dims.filter((d): d is [string, string] => !!d[1]).map(([dimension, value]) => ({ siteId: site.id, day: today, dimension, value, views: 1 }));
  if (rows.length) {
    await db.insert(trafficDaily).values(rows)
      .onConflictDoUpdate({ target: [trafficDaily.siteId, trafficDaily.day, trafficDaily.dimension, trafficDaily.value], set: { views: sql`${trafficDaily.views} + 1` } });
  }
  // Keep about 13 months of detail.
  if (Math.random() < 0.002) {
    const cutoff = new Date(Date.now() - 400 * 86400_000).toISOString().slice(0, 10);
    await db.delete(pageViewsDaily).where(and(eq(pageViewsDaily.siteId, site.id), lt(pageViewsDaily.day, cutoff)));
    await db.delete(trafficDaily).where(and(eq(trafficDaily.siteId, site.id), lt(trafficDaily.day, cutoff)));
  }

  if (newVisitor) jar.set("cms_v", today, { maxAge: 86400, httpOnly: true, sameSite: "lax", path: "/" });
  return new Response(null, { status: 204 });
}

function decodeURIComponentSafe(v: string) {
  try { return decodeURIComponent(v); } catch { return v; }
}
