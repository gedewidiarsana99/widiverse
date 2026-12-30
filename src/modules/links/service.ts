/**
 * Broken-link checker for published posts and pages. Internal links are looked
 * up in the database and storage; external ones are requested (HEAD, then GET
 * when the server dislikes HEAD). Runs weekly from cron or by hand from
 * Admin → SEO & Redirect. Results replace those of the previous scan.
 */
import "server-only";
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { brokenLinks, categories, contentTypes, entries, linkScans, pages, posts, redirects, siteDomains, sites, tags, users } from "@/db/schema";
import { getPublicBaseUrl } from "@/lib/site-url";
import { storage, storageKeyFromUrl } from "@/lib/storage";
import { assertPublicUrl } from "@/lib/webhooks";

const MAX_LINKS = 2000;
const PARALLEL = 5;
const TIMEOUT_MS = 10_000;
const WEEK_MS = 7 * 86400_000;
/** A scan older than this without an end was cut off (server restart). */
const STALE_MS = 60 * 60_000;

const unescape = (s: string) => s.replace(/&amp;/g, "&").replace(/&#38;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

/** Links and images in the HTML, exactly as written. */
export function extractLinks(html: string) {
  const out = new Set<string>();
  for (const m of html.matchAll(/<(?:a|img)\b[^>]*?\s(?:href|src)="([^"]+)"/gi)) if (/^(https?:\/\/|\/(?!\/))/i.test(m[1].trim())) out.add(m[1]);
  return [...out];
}

async function request(url: string, method: "HEAD" | "GET") {
  let next = url;
  for (let hop = 0; hop < 6; hop++) {
    const u = await assertPublicUrl(next); // every hop: a redirect may point inside the network
    const res = await fetch(u, { method, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": "Mozilla/5.0 (compatible; ModernCMS-LinkCheck/1)", Accept: "*/*" } });
    await res.body?.cancel().catch(() => undefined);
    const to = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!to) return res.status;
    next = new URL(to, u).href;
  }
  return 310; // too many redirects
}

/** Why the address does not work, or null. Refusals aimed at bots (401, 403, 429…) are not failures. */
export async function checkExternal(url: string): Promise<string | null> {
  try {
    let status = await request(url, "HEAD");
    if (status >= 400) status = await request(url, "GET");
    if (status === 404 || status === 410) return `Halaman tidak ada (${status})`;
    if (status === 310) return "Pengalihan berputar-putar";
    if (status >= 500 && status < 600) return `Server bermasalah (${status})`;
    return null;
  } catch (e) {
    const err = e as Error & { code?: string; cause?: { code?: string } };
    const code = err.cause?.code ?? err.code ?? "";
    if (code === "ENOTFOUND") return "Domain tidak ditemukan";
    if (code === "EAI_AGAIN") return null; // our own DNS trouble, not theirs
    if (code === "ECONNREFUSED") return "Koneksi ditolak";
    if (/CERT|SSL|TLS|ALTNAME/i.test(code)) return "Sertifikat HTTPS bermasalah";
    if (err.name === "TimeoutError") return "Tidak merespons";
    if (/tidak diizinkan|tidak boleh|harus diawali/.test(err.message)) return err.message;
    if (err instanceof TypeError && /invalid url/i.test(err.message)) return "Alamat tidak valid";
    return "Tidak bisa dihubungi";
  }
}

/** Builds a checker for paths on this site, following the routes in src/app/(site). */
async function internalChecker(siteId: string) {
  const live = (t: typeof posts | typeof pages | typeof entries) => and(eq(t.siteId, siteId), inArray(t.status, ["published", "scheduled"]), lte(t.publishedAt, sql`now()`));
  const [p, pg, c, t, r, types, ent, au] = await Promise.all([
    db.select({ s: posts.slug }).from(posts).where(live(posts)),
    db.select({ s: pages.slug }).from(pages).where(live(pages)),
    db.select({ s: categories.slug }).from(categories).where(eq(categories.siteId, siteId)),
    db.select({ s: tags.slug }).from(tags).where(eq(tags.siteId, siteId)),
    db.select({ s: redirects.source }).from(redirects).where(eq(redirects.siteId, siteId)),
    db.select({ s: contentTypes.key }).from(contentTypes).where(eq(contentTypes.siteId, siteId)),
    db.select({ s: sql<string>`${contentTypes.key} || '/' || ${entries.slug}` }).from(entries).innerJoin(contentTypes, eq(contentTypes.id, entries.typeId)).where(live(entries)),
    db.select({ s: users.username }).from(users).where(isNull(users.deletedAt)),
  ]);
  const set = (rows: { s: string }[]) => new Set(rows.map((x) => x.s));
  const postSet = set(p), pageSet = set(pg), catSet = set(c), tagSet = set(t), typeSet = set(types), entrySet = set(ent), authorSet = set(au);
  const redirectSet = new Set(r.map((x) => x.s.replace(/\/+$/, "") || "/"));
  const fixed = new Set(["", "search", "archive", "category", "newsletter", "sitemap.xml", "robots.txt", "feed.xml", "ads.txt", "favicon.ico"]);

  return async (raw: string): Promise<string | null> => {
    const clean = raw.split(/[?#]/)[0];
    const key = storageKeyFromUrl(clean);
    if (key) return (await storage().get(key)) ? null : "File tidak ada";
    let path: string;
    try { path = decodeURIComponent(clean).replace(/^\/+|\/+$/g, ""); } catch { return "Alamat tidak valid"; }
    const seg = path.split("/");
    const [a, b] = seg;
    if (fixed.has(path) || redirectSet.has(`/${path}`)) return null;
    if (a === "archive" && /^\d{4}$/.test(b ?? "")) return null;
    const ok =
      (seg.length === 1 && (pageSet.has(a) || postSet.has(a) || typeSet.has(a))) ||
      (seg.length === 2 && ((a === "category" && catSet.has(b)) || (a === "tag" && tagSet.has(b)) || (a === "author" && authorSet.has(b)) || (a === "blog" && postSet.has(b)) || entrySet.has(path))) ||
      (seg.length === 3 && /^\d{4}$/.test(a) && /^\d{2}$/.test(b) && postSet.has(seg[2]));
    return ok ? null : "Halaman tidak ada di situs ini";
  };
}

/** Marks a scan as started; false when one is already running. */
export async function claimScan(siteId: string) {
  const now = new Date();
  const rows = await db
    .insert(linkScans)
    .values({ siteId, startedAt: now })
    .onConflictDoUpdate({
      target: linkScans.siteId,
      set: { startedAt: now, finishedAt: null },
      setWhere: or(sql`${linkScans.finishedAt} is not null`, lte(linkScans.startedAt, new Date(now.getTime() - STALE_MS))),
    })
    .returning({ siteId: linkScans.siteId });
  return rows.length > 0;
}

/** Checks everything and stores what is broken. Call `claimScan` first. */
export async function scanLinks(siteId: string) {
  const [postRows, pageRows, domains, base] = await Promise.all([
    db.select({ id: posts.id, content: posts.content }).from(posts).where(and(eq(posts.siteId, siteId), eq(posts.status, "published"))),
    db.select({ id: pages.id, content: pages.content }).from(pages).where(and(eq(pages.siteId, siteId), eq(pages.status, "published"))),
    db.select({ d: siteDomains.domain }).from(siteDomains).where(eq(siteDomains.siteId, siteId)),
    getPublicBaseUrl(siteId),
  ]);
  const hosts = new Set([new URL(base).hostname, ...domains.map((x) => x.d)].map((h) => h.replace(/^www\./, "")));

  const uses = new Map<string, { entityType: "post" | "page"; entityId: string }[]>();
  const collect = (entityType: "post" | "page", rows: { id: string; content: string }[]) => {
    for (const row of rows) for (const url of extractLinks(row.content)) {
      if (!uses.has(url) && uses.size >= MAX_LINKS) continue;
      uses.set(url, [...(uses.get(url) ?? []), { entityType, entityId: row.id }]);
    }
  };
  collect("post", postRows);
  collect("page", pageRows);

  const internal = await internalChecker(siteId);
  const queue = [...uses.keys()];
  const found: { url: string; reason: string }[] = [];
  const worker = async () => {
    for (let raw = queue.shift(); raw !== undefined; raw = queue.shift()) {
      const url = unescape(raw);
      let reason: string | null;
      if (url.startsWith("/")) reason = await internal(url);
      else {
        let u: URL | null = null;
        try { u = new URL(url); } catch { /* reported below */ }
        if (!u) reason = "Alamat tidak valid";
        else if (storageKeyFromUrl(url)) reason = await internal(url);
        else reason = hosts.has(u.hostname.replace(/^www\./, "")) ? await internal(u.pathname) : await checkExternal(url);
      }
      if (reason) found.push({ url: raw, reason });
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));

  const rows = found.flatMap((f) => uses.get(f.url)!.map((x) => ({ siteId, ...x, ...f })));
  await db.transaction(async (tx) => {
    await tx.delete(brokenLinks).where(eq(brokenLinks.siteId, siteId));
    for (let i = 0; i < rows.length; i += 200) await tx.insert(brokenLinks).values(rows.slice(i, i + 200));
    await tx.update(linkScans).set({ finishedAt: new Date(), checked: uses.size }).where(eq(linkScans.siteId, siteId));
  });
  return { checked: uses.size, broken: found.length };
}

/** Sites not scanned in the last week, already claimed. */
export async function claimDueScans() {
  const weekAgo = new Date(Date.now() - WEEK_MS);
  const rows = await db
    .select({ id: sites.id })
    .from(sites)
    .leftJoin(linkScans, eq(linkScans.siteId, sites.id))
    .where(and(isNull(sites.deletedAt), or(isNull(linkScans.siteId), lte(linkScans.startedAt, weekAgo))));
  const out: string[] = [];
  for (const { id } of rows) if (await claimScan(id)) out.push(id);
  return out;
}

/** Results of the last scan, without links that have since been removed from the content. */
export async function listBrokenLinks(siteId: string) {
  const pick = { id: brokenLinks.id, url: brokenLinks.url, reason: brokenLinks.reason, entityId: brokenLinks.entityId };
  const mine = (type: string) => and(eq(brokenLinks.siteId, siteId), eq(brokenLinks.entityType, type));
  const [inPosts, inPages, [scan]] = await Promise.all([
    db.select({ ...pick, title: posts.title }).from(brokenLinks).innerJoin(posts, eq(posts.id, brokenLinks.entityId)).where(and(mine("post"), sql`strpos(${posts.content}, ${brokenLinks.url}) > 0`)),
    db.select({ ...pick, title: pages.title }).from(brokenLinks).innerJoin(pages, eq(pages.id, brokenLinks.entityId)).where(and(mine("page"), sql`strpos(${pages.content}, ${brokenLinks.url}) > 0`)),
    db.select().from(linkScans).where(eq(linkScans.siteId, siteId)),
  ]);
  const running = !!scan && !scan.finishedAt && Date.now() - scan.startedAt.getTime() < STALE_MS;
  return {
    scan: scan ? { running, finishedAt: scan.finishedAt, checked: scan.checked } : null,
    links: [...inPosts.map((r) => ({ ...r, type: "posts" as const })), ...inPages.map((r) => ({ ...r, type: "pages" as const }))].map((r) => ({ ...r, url: unescape(r.url) })),
  };
}
