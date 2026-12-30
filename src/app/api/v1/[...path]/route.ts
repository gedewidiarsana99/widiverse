/**
 * Public read-only REST API (headless use). Enabled in Admin → API.
 *
 *   GET /api/v1/site
 *   GET /api/v1/posts?page=&per_page=&category=<slug>&tag=<slug>&search=&include=content
 *   GET /api/v1/posts/<slug>
 *   GET /api/v1/pages            GET /api/v1/pages/<slug>
 *   GET /api/v1/categories       GET /api/v1/tags
 *   GET /api/v1/types            GET /api/v1/entries/<type>?page=&per_page=   GET /api/v1/entries/<type>/<slug>
 *
 * Auth: "Authorization: Bearer <key>" or "X-API-Key: <key>", unless anonymous
 * access is allowed. Only published content is ever returned.
 */
import { createHash } from "node:crypto";
import { and, asc, count, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { apiKeys, categories, contentTypes, entries, media, pages, tags } from "@/db/schema";
import { getPublicSite, type PublicSite } from "@/lib/tenant";
import { getSettings } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import { getPublishedPost, listPublishedPosts } from "@/modules/public/queries";
import { entryIsLive, getPublishedEntry } from "@/modules/entries/queries";
import { expandBlocks } from "@/modules/blocks/service";

type Json = Record<string, unknown> | unknown[];

function corsHeaders(req: Request, origins: string): Record<string, string> {
  const list = origins.split(/\s+/).map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
  if (!list.length) return {};
  const origin = req.headers.get("origin");
  const allow = list.includes("*") ? "*" : origin && list.includes(origin) ? origin : null;
  return allow ? { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Headers": "Authorization, X-API-Key", "Access-Control-Allow-Methods": "GET, OPTIONS", Vary: "Origin" } : {};
}

function reply(body: Json, status: number, extra: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": status === 200 ? "public, max-age=60" : "no-store", ...extra } });
}

const int = (v: string | null, def: number, max: number) => Math.min(max, Math.max(1, Number(v) || def));

async function authorize(req: Request, site: PublicSite, allowAnonymous: boolean) {
  const raw = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? req.headers.get("x-api-key") ?? "";
  if (!raw) return allowAnonymous ? { ok: true as const, who: "anon" } : { ok: false as const };
  const hash = createHash("sha256").update(raw.trim()).digest("hex");
  const [key] = await db.select().from(apiKeys).where(and(eq(apiKeys.keyHash, hash), eq(apiKeys.siteId, site.id), isNull(apiKeys.revokedAt)));
  if (!key) return { ok: false as const };
  if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > 5 * 60_000) await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));
  return { ok: true as const, who: key.id };
}

async function handle(req: Request, path: string[], site: PublicSite) {
  const url = new URL(req.url);
  const q = url.searchParams;
  const s = await getSettings(site.id);
  const base = (s.general.siteUrl || site.baseUrl).replace(/\/$/, "");
  const abs = (u: string | null | undefined) => (u ? (u.startsWith("http") ? u : base + u) : null);
  const [resource, a, b] = path;

  if (resource === "site" && !a) {
    return { name: s.general.siteName, tagline: s.general.tagline, url: base, language: "id", timezone: s.general.timezone };
  }

  if (resource === "posts" && !a) {
    const perPage = int(q.get("per_page"), 10, 50);
    let categoryIds: string[] | undefined;
    let tagId: string | undefined;
    if (q.get("category")) {
      const [c] = await db.select({ id: categories.id }).from(categories).where(and(eq(categories.siteId, site.id), eq(categories.slug, q.get("category")!)));
      if (!c) return { data: [], total: 0, page: 1, totalPages: 1 };
      categoryIds = [c.id];
    }
    if (q.get("tag")) {
      const [t] = await db.select({ id: tags.id }).from(tags).where(and(eq(tags.siteId, site.id), eq(tags.slug, q.get("tag")!)));
      if (!t) return { data: [], total: 0, page: 1, totalPages: 1 };
      tagId = t.id;
    }
    const list = await listPublishedPosts({ siteId: site.id, page: int(q.get("page"), 1, 10000), perPage, categoryIds, tagId, q: q.get("search")?.slice(0, 100) || undefined });
    const withContent = q.get("include") === "content";
    const data = await Promise.all(list.posts.map(async (p) => {
      const item: Record<string, unknown> = {
        id: p.id, title: p.title, slug: p.slug, url: abs(p.url), excerpt: p.excerpt, publishedAt: p.publishedAt, readingMinutes: p.readingMinutes,
        author: p.author, categories: p.categories, featuredImage: p.featuredImage ? { ...p.featuredImage, url: abs(p.featuredImage.url) } : null,
      };
      if (withContent) {
        const full = await getPublishedPost(site.id, p.slug);
        item.contentHtml = full ? await expandBlocks(site.id, full.post.content) : null;
      }
      return item;
    }));
    return { data, total: list.total, page: list.page, totalPages: list.totalPages };
  }

  if (resource === "posts" && a && !b) {
    const r = await getPublishedPost(site.id, a);
    if (!r) return null;
    return {
      id: r.post.id, title: r.post.title, slug: r.post.slug, url: abs(r.url), excerpt: r.post.excerpt, contentHtml: await expandBlocks(site.id, r.post.content),
      publishedAt: r.post.publishedAt, updatedAt: r.post.updatedAt,
      author: r.author ? { name: r.author.name, username: r.author.username, bio: r.author.bio, avatarUrl: abs(r.author.avatarUrl) } : null,
      coAuthors: r.coAuthors, language: r.post.language || s.general.language, translations: r.translations, categories: r.categories.map(({ name, slug }) => ({ name, slug })), tags: r.tags.map(({ name, slug }) => ({ name, slug })),
      featuredImage: r.image ? { url: abs(r.image.url), alt: r.image.alt, width: r.image.width, height: r.image.height } : null,
      seo: { title: r.post.seo.title || null, description: r.post.seo.description || null },
    };
  }

  if (resource === "pages") {
    const live = and(eq(pages.siteId, site.id), inArray(pages.status, ["published", "scheduled"]), lte(pages.publishedAt, sql`now()`));
    if (!a) {
      const rows = await db.select({ id: pages.id, title: pages.title, slug: pages.slug, template: pages.template, parentId: pages.parentId, menuOrder: pages.menuOrder, updatedAt: pages.updatedAt })
        .from(pages).where(live).orderBy(asc(pages.menuOrder), asc(pages.title)).limit(500);
      return { data: rows.map((p) => ({ ...p, url: `${base}/${p.slug}` })) };
    }
    if (b) return null;
    const [p] = await db.select({ page: pages, imgUrl: media.url, imgAlt: media.alt }).from(pages).leftJoin(media, eq(media.id, pages.featuredImageId)).where(and(live, eq(pages.slug, a)));
    if (!p) return null;
    return {
      id: p.page.id, title: p.page.title, slug: p.page.slug, url: `${base}/${p.page.slug}`, template: p.page.template, contentHtml: await expandBlocks(site.id, p.page.content),
      publishedAt: p.page.publishedAt, updatedAt: p.page.updatedAt, featuredImage: p.imgUrl ? { url: abs(p.imgUrl), alt: p.imgAlt } : null,
      seo: { title: p.page.seo.title || null, description: p.page.seo.description || null },
    };
  }

  if (resource === "categories" && !a) {
    const rows = await db.select({ id: categories.id, name: categories.name, slug: categories.slug, description: categories.description, parentId: categories.parentId })
      .from(categories).where(eq(categories.siteId, site.id)).orderBy(asc(categories.name));
    return { data: rows.map((c) => ({ ...c, url: `${base}/category/${c.slug}` })) };
  }
  if (resource === "tags" && !a) {
    const rows = await db.select({ id: tags.id, name: tags.name, slug: tags.slug }).from(tags).where(eq(tags.siteId, site.id)).orderBy(asc(tags.name));
    return { data: rows.map((t) => ({ ...t, url: `${base}/tag/${t.slug}` })) };
  }

  if (resource === "types" && !a) {
    const rows = await db.select().from(contentTypes).where(eq(contentTypes.siteId, site.id)).orderBy(asc(contentTypes.name));
    return { data: rows.map((t) => ({ key: t.key, name: t.name, singular: t.singular, description: t.description, url: t.hasArchive ? `${base}/${t.key}` : null, fields: t.fields.map(({ key, label, type, options }) => ({ key, label, type, ...(type === "select" ? { options } : {}) })) })) };
  }

  if (resource === "entries" && a) {
    const [type] = await db.select().from(contentTypes).where(and(eq(contentTypes.siteId, site.id), eq(contentTypes.key, a)));
    if (!type) return null;
    const shape = (e: typeof entries.$inferSelect, img?: { url: string; alt: string | null } | null, full = false) => ({
      id: e.id, title: e.title, slug: e.slug, url: `${base}/${type.key}/${e.slug}`, excerpt: e.excerpt, publishedAt: e.publishedAt, updatedAt: e.updatedAt,
      fields: Object.fromEntries(type.fields.map((f) => [f.key, f.type === "image" ? abs(e.fields[f.key] as string | undefined) : e.fields[f.key] ?? null])),
      featuredImage: img ? { url: abs(img.url), alt: img.alt } : null,
      ...(full ? { contentHtml: e.content, seo: { title: e.seo.title || null, description: e.seo.description || null } } : {}),
    });
    if (!b) {
      const perPage = int(q.get("per_page"), 10, 50);
      const page = int(q.get("page"), 1, 10000);
      const where = and(eq(entries.siteId, site.id), eq(entries.typeId, type.id), entryIsLive());
      const [rows, [{ total }]] = await Promise.all([
        db.select({ e: entries, url: media.url, alt: media.alt }).from(entries).leftJoin(media, eq(media.id, entries.featuredImageId)).where(where).orderBy(desc(entries.publishedAt)).limit(perPage).offset((page - 1) * perPage),
        db.select({ total: count() }).from(entries).where(where),
      ]);
      return { data: rows.map((r) => shape(r.e, r.url ? { url: r.url, alt: r.alt } : null, q.get("include") === "content")), total, page, totalPages: Math.max(1, Math.ceil(total / perPage)) };
    }
    const r = await getPublishedEntry(site.id, a, b);
    return r ? shape({ ...r.entry, content: await expandBlocks(site.id, r.entry.content) }, r.image, true) : null;
  }
  return undefined;
}

async function run(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const site = await getPublicSite();
  if (!site) return reply({ error: "not_found" }, 404);
  const s = await getSettings(site.id);
  const cors = corsHeaders(req, s.api.corsOrigins);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (!s.api.enabled) return reply({ error: "api_disabled", message: "API belum diaktifkan di Admin → API." }, 404, cors);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const auth = await authorize(req, site, s.api.allowAnonymous);
  if (!auth.ok) return reply({ error: "unauthorized", message: "API key tidak valid atau tidak ada." }, 401, { ...cors, "WWW-Authenticate": "Bearer" });
  if (!(await rateLimit(`api:${auth.who === "anon" ? ip : auth.who}`, 120, 60_000)).ok) return reply({ error: "rate_limited", message: "Batas 120 permintaan per menit." }, 429, { ...cors, "Retry-After": "60" });

  const path = (await ctx.params).path.map((p) => decodeURIComponent(p)).filter(Boolean);
  try {
    const body = await handle(req, path, site);
    if (body === undefined) return reply({ error: "unknown_endpoint" }, 404, cors);
    if (body === null) return reply({ error: "not_found" }, 404, cors);
    return reply(body, 200, auth.who === "anon" ? cors : { ...cors, "Cache-Control": "private, max-age=60" });
  } catch (e) {
    console.error("[api]", e);
    return reply({ error: "server_error" }, 500, cors);
  }
}

export const GET = run;
export const OPTIONS = run;
