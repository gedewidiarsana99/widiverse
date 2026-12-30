/** One-click unsubscribe (RFC 8058) from the List-Unsubscribe header. */
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { subscribers } from "@/db/schema";
import { getPublicSite } from "@/lib/tenant";

export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const site = await getPublicSite();
  if (!site || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return new Response("Bad request", { status: 400 });
  await db.update(subscribers).set({ status: "unsubscribed", unsubscribedAt: new Date() }).where(and(eq(subscribers.siteId, site.id), eq(subscribers.token, token)));
  return new Response("OK");
}
