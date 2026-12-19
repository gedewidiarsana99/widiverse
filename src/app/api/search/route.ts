/** Lightweight search for the theme's search palette (titles only, max 8). */
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSite } from "@/lib/tenant";
import { listPublishedPosts } from "@/modules/public/queries";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ results: [] });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!(await rateLimit(`search:${ip}`, 60, 60_000)).ok) return NextResponse.json({ results: [] }, { status: 429 });
  const site = await getPublicSite();
  if (!site) return NextResponse.json({ results: [] }, { status: 404 });
  const { posts, total } = await listPublishedPosts({ siteId: site.id, q, perPage: 8 });
  return NextResponse.json(
    {
      total,
      results: posts.map((p) => {
        const img = p.featuredImage;
        // Prefer the small 320w variant generated at upload (WebP only).
        const thumb = img ? (img.url.endsWith(".webp") && (!img.width || img.width > 320) ? img.url.replace(/\.webp$/, "-320w.webp") : img.url) : null;
        return {
          title: p.title,
          url: p.url,
          excerpt: p.excerpt,
          category: p.categories[0] ?? null,
          publishedAt: p.publishedAt,
          readingMinutes: p.readingMinutes,
          thumb,
        };
      }),
    },
    { headers: { "Cache-Control": "private, max-age=30" } },
  );
}
