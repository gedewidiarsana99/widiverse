/**
 * Blogger → Modern CMS importer.
 *
 * 1. `startBloggerImport` parses the uploaded export, stores the parsed result
 *    as a private job file and returns a summary (nothing is written yet).
 * 2. `runBloggerBatch` imports a few entries per call (the UI loops with a
 *    progress bar), so big blogs never hit request time limits. Each entry is
 *    tagged `seo.importSource = "blogger:<id>"`, so running again – or resuming
 *    after an error – never creates duplicates.
 *
 * Per entry: unique slug from the old URL, labels → categories/tags, images
 * downloaded from Google's image hosts into Media (WebP + variants), comments
 * with their threads, and a 301 redirect from the old Blogger URL.
 * Importing only adds content; nothing existing is deleted.
 */
import "server-only";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, comments, pages, postCategories, posts, postTags, redirects, roles, siteMembers, tags } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { postPath, RESERVED_SLUGS } from "@/lib/permalink";
import { plainText, sanitizeContent } from "@/lib/sanitize";
import { slugify } from "@/lib/utils";
import { processUpload, MAX_IMAGE_BYTES } from "@/modules/media/service";
import { parseBlogger, type BloggerComment, type BloggerItem, type ParsedBlogger } from "./blogger-parse";

export type ImportOptions = {
  labelsAs: "categories" | "tags" | "both";
  downloadImages: boolean;
  importComments: boolean;
  importDrafts: boolean;
  createRedirects: boolean;
  authorId: string;
};
export type BatchResult = { processed: number; total: number; imported: number; skipped: number; images: number; imageFailures: number; comments: number; redirects: number; done: boolean; warnings: string[] };

type Ctx = { site: { id: string }; user: { id: string } };
type Job = ParsedBlogger & { createdAt: string };

const jobDir = (siteId: string) => path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.BACKUP_DIR ?? "./storage/backups", siteId, "imports");
const TOKEN = /^[a-f0-9]{24}$/;

async function loadJob(siteId: string, token: string): Promise<Job | null> {
  if (!TOKEN.test(token)) return null;
  try {
    const raw = JSON.parse(await readFile(path.join(jobDir(siteId), `${token}.json`), "utf8")) as Job;
    const revive = (d: unknown) => (typeof d === "string" ? new Date(d) : null);
    for (const i of raw.items) Object.assign(i, { publishedAt: revive(i.publishedAt), updatedAt: revive(i.updatedAt) });
    for (const c of raw.comments) c.publishedAt = revive(c.publishedAt);
    return raw;
  } catch {
    return null;
  }
}

/** Entries in import order: pages first, then posts oldest → newest. */
const ordered = (job: Job, includeDrafts: boolean) =>
  job.items
    .filter((i) => includeDrafts || i.status === "published")
    .sort((a, b) => (a.kind === b.kind ? (a.publishedAt?.getTime() ?? 0) - (b.publishedAt?.getTime() ?? 0) : a.kind === "page" ? -1 : 1));

export async function startBloggerImport(ctx: Ctx, xml: string) {
  const parsed = parseBlogger(xml);
  const token = randomBytes(12).toString("hex");
  await mkdir(jobDir(ctx.site.id), { recursive: true });
  await writeFile(path.join(jobDir(ctx.site.id), `${token}.json`), JSON.stringify({ ...parsed, createdAt: new Date().toISOString() }));
  const posts_ = parsed.items.filter((i) => i.kind === "post");
  const labels = new Set(parsed.items.flatMap((i) => i.labels));
  const images = parsed.items.reduce((n, i) => n + (i.html.match(/<img\b/gi)?.length ?? 0), 0);
  const existing = await alreadyImported(ctx.site.id, parsed.items.map((i) => `blogger:${i.id}`));
  return {
    token,
    blogTitle: parsed.blogTitle,
    blogUrl: parsed.blogUrl,
    counts: {
      posts: posts_.filter((i) => i.status === "published").length,
      drafts: parsed.items.filter((i) => i.status === "draft").length,
      pages: parsed.items.filter((i) => i.kind === "page" && i.status === "published").length,
      comments: parsed.comments.filter((c) => c.status !== "spam").length,
      labels: labels.size,
      images,
      alreadyImported: existing.size,
    },
    labels: [...labels].slice(0, 30),
    sample: posts_.slice(-5).reverse().map((i) => i.title || "(tanpa judul)"),
  };
}

async function alreadyImported(siteId: string, sources: string[]) {
  if (!sources.length) return new Set<string>();
  const list = sql.join(sources.map((s) => sql`${s}`), sql`, `);
  const [a, b] = await Promise.all([
    db.select({ s: sql<string>`${posts.seo}->>'importSource'` }).from(posts).where(and(eq(posts.siteId, siteId), sql`${posts.seo}->>'importSource' in (${list})`)),
    db.select({ s: sql<string>`${pages.seo}->>'importSource'` }).from(pages).where(and(eq(pages.siteId, siteId), sql`${pages.seo}->>'importSource' in (${list})`)),
  ]);
  return new Set([...a, ...b].map((r) => r.s));
}

export async function cancelBloggerImport(siteId: string, token: string) {
  if (TOKEN.test(token)) await unlink(path.join(jobDir(siteId), `${token}.json`)).catch(() => undefined);
}

/* ---------------- helpers ---------------- */

async function uniqueSlug(siteId: string, wanted: string) {
  let base = slugify(wanted).slice(0, 100) || "tulisan";
  if (RESERVED_SLUGS.has(base)) base = `${base}-1`;
  for (let n = 1; ; n++) {
    const s = n === 1 ? base : `${base}-${n}`;
    const [p] = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.siteId, siteId), eq(posts.slug, s))).limit(1);
    const [g] = await db.select({ id: pages.id }).from(pages).where(and(eq(pages.siteId, siteId), eq(pages.slug, s))).limit(1);
    if (!p && !g) return s;
  }
}

/** Old URL "/2024/05/cara-instal.html" → "cara-instal". */
const slugFromPath = (p: string | null) => (p ? decodeURIComponent(p.split("/").pop() ?? "").replace(/\.html?$/i, "") : "");

const IMAGE_HOST = /(^|\.)(googleusercontent\.com|blogspot\.com|blogger\.com|ggpht\.com)$/i;
const isBloggerImage = (u: string) => {
  try {
    const url = new URL(u.startsWith("//") ? `https:${u}` : u);
    return (url.protocol === "https:" || url.protocol === "http:") && IMAGE_HOST.test(url.hostname);
  } catch {
    return false;
  }
};
/** Ask Google for the full-size image instead of the thumbnail in the post. */
const fullSize = (u: string) => {
  const url = u.startsWith("//") ? `https:${u}` : u.replace(/^http:/, "https:");
  return url.replace(/\/s\d+(-[a-z0-9-]+)?\/(?=[^/]+$)/i, "/s1600/").replace(/=s\d+(-[a-z0-9-]+)?$/i, "=s1600").replace(/=w\d+-h\d+[^/]*$/i, "=s1600");
};

async function download(url: string): Promise<File | null> {
  let current = url;
  for (let hop = 0; hop < 3; hop++) {
    if (!isBloggerImage(current)) return null; // never follow redirects off Google's image hosts
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 20_000);
    try {
      const res = await fetch(current, { redirect: "manual", signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; CMS-Importer)" } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        current = new URL(res.headers.get("location")!, current).toString();
        continue;
      }
      if (!res.ok) return null;
      const len = Number(res.headers.get("content-length") ?? 0);
      if (len > MAX_IMAGE_BYTES) return null;
      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_IMAGE_BYTES) return null;
      const type = res.headers.get("content-type")?.split(";")[0] ?? "image/jpeg";
      const name = decodeURIComponent(new URL(current).pathname.split("/").pop() || "gambar").replace(/=.*$/, "").slice(0, 80) || "gambar";
      return new File([buf], /\.[a-z0-9]{3,4}$/i.test(name) ? name : `${name}.jpg`, { type });
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }
  return null;
}

async function mapLimit<T, R>(list: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (i < list.length) {
      const idx = i++;
      out[idx] = await fn(list[idx]);
    }
  }));
  return out;
}

/** Downloads Blogger-hosted images into Media and rewrites the HTML. */
async function importImages(ctx: Ctx, html: string, cache: Map<string, { id: string; url: string }>) {
  const srcs = [...html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]).filter(isBloggerImage);
  let failures = 0;
  let firstId: string | null = null;
  await mapLimit([...new Set(srcs)], 4, async (src) => {
    const key = fullSize(src);
    if (cache.has(key)) return;
    const file = await download(key) ?? (key !== src ? await download(src) : null);
    if (!file) { failures++; return; }
    try {
      const row = await processUpload({ siteId: ctx.site.id, uploaderId: ctx.user.id, file });
      cache.set(key, { id: row.id, url: row.url });
    } catch {
      failures++;
    }
  });
  let out = html;
  // <a href="(same image, bigger)"><img src="…"></a> → just the image (the lightbox zooms it)
  out = out.replace(/<a\b[^>]*\shref\s*=\s*["']([^"']+)["'][^>]*>\s*(<img\b[^>]*>)\s*<\/a>/gi, (m, href: string, img: string) => (isBloggerImage(href) ? img : m));
  out = out.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = /\ssrc\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!src || !isBloggerImage(src)) return tag;
    const hit = cache.get(fullSize(src));
    if (!hit) return tag;
    firstId ??= hit.id;
    return tag
      .replace(/\s(srcset|data-original-width|data-original-height|width|height|border)\s*=\s*["'][^"']*["']/gi, "")
      .replace(/\ssrc\s*=\s*["'][^"']+["']/i, ` src="${hit.url}"`);
  });
  if (!firstId) {
    const first = srcs.map((s) => cache.get(fullSize(s))).find(Boolean);
    firstId = first?.id ?? null;
  }
  return { html: out, featuredId: firstId as string | null, failures, count: srcs.length - failures };
}

/** Find or create a category/tag for a label; also redirect the old label page. */
async function termFor(ctx: Ctx, kind: "categories" | "tags", label: string, opts: ImportOptions, cache: Map<string, string>, stats: { redirects: number }) {
  const slug = slugify(label) || `label-${randomBytes(2).toString("hex")}`;
  const ck = `${kind}:${slug}`;
  if (cache.has(ck)) return cache.get(ck)!;
  const table = kind === "categories" ? categories : tags;
  let [row] = await db.select({ id: table.id }).from(table).where(and(eq(table.siteId, ctx.site.id), eq(table.slug, slug))).limit(1);
  if (!row) [row] = await db.insert(table).values({ siteId: ctx.site.id, name: label.slice(0, 100), slug }).onConflictDoNothing().returning({ id: table.id });
  if (!row) [row] = await db.select({ id: table.id }).from(table).where(and(eq(table.siteId, ctx.site.id), eq(table.slug, slug))).limit(1);
  cache.set(ck, row.id);
  // Blogger label page → category page (or tag page when labels are tags only)
  const prefer = opts.labelsAs === "tags" ? "tags" : "categories";
  if (opts.createRedirects && kind === prefer) {
    const r = await db.insert(redirects).values({ siteId: ctx.site.id, source: `/search/label/${label}`, destination: `/${kind === "categories" ? "category" : "tag"}/${slug}`, statusCode: 301 }).onConflictDoNothing().returning({ id: redirects.id });
    stats.redirects += r.length;
  }
  return row.id;
}

const commentText = (html: string) => plainText(html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")).trim();

/* ---------------- batch ---------------- */

export async function runBloggerBatch(ctx: Ctx, token: string, opts: ImportOptions, offset: number, limit = 8): Promise<BatchResult | null> {
  const job = await loadJob(ctx.site.id, token);
  if (!job) return null;
  const list = ordered(job, opts.importDrafts);
  const slice = list.slice(offset, offset + limit);
  const settings = await getSettings(ctx.site.id);
  const structure = settings.writing.permalinkStructure;

  // Author must belong to this site.
  const [member] = await db.select({ userId: siteMembers.userId }).from(siteMembers).innerJoin(roles, eq(roles.id, siteMembers.roleId)).where(and(eq(siteMembers.siteId, ctx.site.id), eq(siteMembers.userId, opts.authorId))).limit(1);
  const authorId = member?.userId ?? ctx.user.id;

  const done = await alreadyImported(ctx.site.id, slice.map((i) => `blogger:${i.id}`));
  const imgCache = new Map<string, { id: string; url: string }>();
  const termCache = new Map<string, string>();
  const stats = { redirects: 0 };
  const result: BatchResult = { processed: Math.min(offset + slice.length, list.length), total: list.length, imported: 0, skipped: 0, images: 0, imageFailures: 0, comments: 0, redirects: 0, done: false, warnings: [] };
  const byPost = new Map<string, BloggerComment[]>();
  if (opts.importComments) for (const c of job.comments) if (c.status !== "spam") (byPost.get(c.postId) ?? byPost.set(c.postId, []).get(c.postId)!).push(c);

  for (const item of slice) {
    const source = `blogger:${item.id}`;
    if (done.has(source)) { result.skipped++; continue; }
    try {
      await importOne(ctx, item, opts, { authorId, structure, imgCache, termCache, stats, result, comments: byPost.get(item.id) ?? [] });
      result.imported++;
    } catch (e) {
      result.skipped++;
      result.warnings.push(`Gagal mengimpor "${item.title || item.id}": ${e instanceof Error ? e.message : "kesalahan"}`);
    }
  }
  result.redirects = stats.redirects;
  if (offset + limit >= list.length) {
    result.done = true;
    await cancelBloggerImport(ctx.site.id, token);
  }
  return result;
}

async function importOne(
  ctx: Ctx,
  item: BloggerItem,
  opts: ImportOptions,
  s: { authorId: string; structure: "plain" | "blog" | "date"; imgCache: Map<string, { id: string; url: string }>; termCache: Map<string, string>; stats: { redirects: number }; result: BatchResult; comments: BloggerComment[] },
) {
  const siteId = ctx.site.id;
  let html = item.html;
  let featuredId: string | null = null;
  if (opts.downloadImages) {
    const r = await importImages(ctx, html, s.imgCache);
    html = r.html;
    featuredId = r.featuredId;
    s.result.images += r.count;
    s.result.imageFailures += r.failures;
  }
  const content = sanitizeContent(html);
  const title = plainText(item.title).slice(0, 300) || "(Tanpa judul)";
  const slug = await uniqueSlug(siteId, slugFromPath(item.path) || item.title || `tulisan-${item.id}`);
  const status = item.status === "published" ? "published" : "draft";
  const publishedAt = item.publishedAt ?? new Date();
  const seo = { importSource: `blogger:${item.id}`, ...(item.description ? { description: item.description.slice(0, 320) } : {}) };
  const createdAt = item.publishedAt ?? new Date();
  const updatedAt = item.updatedAt ?? createdAt;

  let newPath: string;
  if (item.kind === "page") {
    await db.insert(pages).values({ siteId, authorId: s.authorId, title, slug, content, status, publishedAt: status === "published" ? publishedAt : null, featuredImageId: featuredId, seo, createdAt, updatedAt });
    newPath = `/${slug}`;
  } else {
    const [row] = await db.insert(posts).values({
      siteId, authorId: s.authorId, title, slug, content, status, publishedAt: status === "published" ? publishedAt : null,
      excerpt: item.description?.slice(0, 500) ?? null, featuredImageId: featuredId, seo, createdAt, updatedAt,
    }).returning({ id: posts.id });
    newPath = postPath({ slug, publishedAt }, s.structure);

    for (const label of item.labels.slice(0, 20)) {
      if (opts.labelsAs !== "tags") {
        const id = await termFor(ctx, "categories", label, opts, s.termCache, s.stats);
        await db.insert(postCategories).values({ postId: row.id, categoryId: id }).onConflictDoNothing();
      }
      if (opts.labelsAs !== "categories") {
        const id = await termFor(ctx, "tags", label, opts, s.termCache, s.stats);
        await db.insert(postTags).values({ postId: row.id, tagId: id }).onConflictDoNothing();
      }
    }

    // Comments, parents before replies.
    const idMap = new Map<string, string>();
    for (const c of [...s.comments].sort((a, b) => (a.publishedAt?.getTime() ?? 0) - (b.publishedAt?.getTime() ?? 0))) {
      const text = commentText(c.html);
      if (!text) continue;
      const [cr] = await db.insert(comments).values({
        siteId, postId: row.id, parentId: c.parentId ? idMap.get(c.parentId) ?? null : null,
        authorName: plainText(c.author).slice(0, 80) || "Anonim", authorEmail: "imported@blogger.invalid", authorUrl: null,
        content: text.slice(0, 5000), status: c.status, createdAt: c.publishedAt ?? createdAt,
      }).returning({ id: comments.id });
      idMap.set(c.id, cr.id);
      s.result.comments++;
    }
  }

  if (opts.createRedirects && item.path) {
    const source = decodeURIComponent(item.path);
    if (source !== newPath) {
      const r = await db.insert(redirects).values({ siteId, source, destination: newPath, statusCode: 301 }).onConflictDoNothing().returning({ id: redirects.id });
      s.stats.redirects += r.length;
    }
  }
}
