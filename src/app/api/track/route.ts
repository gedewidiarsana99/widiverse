/** Page-view beacon: increments daily views (+ unique visitor via cookie) and the post's view counter. */
import { cookies } from "next/headers";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { posts, siteStatsDaily } from "@/db/schema";
import { getPublicSite } from "@/lib/tenant";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const site = await getPublicSite();
  if (!site) return new Response(null, { status: 204 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`track:${ip}`, 120, 60_000)).ok) return new Response(null, { status: 204 });
  if (/bot|crawler|spider|preview/i.test(req.headers.get("user-agent") ?? "")) return new Response(null, { status: 204 });

  let postId: string | null = null;
  try { postId = (JSON.parse(await req.text()) as { postId?: string }).postId ?? null; } catch {}
  const jar = await cookies();
  const today = new Date().toISOString().slice(0, 10);
  const newVisitor = jar.get("cms_v")?.value !== today;
  await db
    .insert(siteStatsDaily)
    .values({ siteId: site.id, day: today, views: 1, visitors: newVisitor ? 1 : 0 })
    .onConflictDoUpdate({ target: [siteStatsDaily.siteId, siteStatsDaily.day], set: { views: sql`${siteStatsDaily.views} + 1`, visitors: sql`${siteStatsDaily.visitors} + ${newVisitor ? 1 : 0}` } });
  if (postId && /^[0-9a-f-]{36}$/i.test(postId)) await db.update(posts).set({ viewCount: sql`${posts.viewCount} + 1` }).where(and(eq(posts.id, postId), eq(posts.siteId, site.id)));
  if (newVisitor) jar.set("cms_v", today, { maxAge: 86400, httpOnly: true, sameSite: "lax", path: "/" });
  return new Response(null, { status: 204 });
}
