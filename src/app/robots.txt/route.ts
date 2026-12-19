import { getPublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const site = await getPublicSite();
  if (!site) return new Response("User-agent: *\nDisallow: /\n");
  const s = await getSettings(site.id);
  const base = (s.general.siteUrl || site.baseUrl).replace(/\/$/, "");
  const body = s.reading.discourageSearchEngines
    ? "User-agent: *\nDisallow: /\n"
    : `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /preview/\nDisallow: /search\n${s.seo.robotsExtra ? s.seo.robotsExtra.trim() + "\n" : ""}\nSitemap: ${base}/sitemap.xml\n`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
