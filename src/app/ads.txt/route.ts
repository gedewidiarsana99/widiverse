/**
 * /ads.txt — Authorized Digital Sellers file required by AdSense. Built from
 * the publisher ID in Pengaturan → Iklan plus any extra lines entered there.
 */
import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const site = await getPublicSite();
  if (!site) return new Response("Not found", { status: 404 });
  const a = (await getSettings(site.id)).ads;
  const lines: string[] = [];
  // Keep the record even while ads are switched off, so the site stays authorised.
  if (a.publisherId) lines.push(`google.com, ${a.publisherId.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0`);
  const extra = a.adsTxtExtra.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  lines.push(...extra);
  if (!lines.length) return new Response("Not found", { status: 404 });
  return new Response(lines.join("\n") + "\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}
