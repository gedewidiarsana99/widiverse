/**
 * Public-site read model. Only published content whose publish date has passed
 * is ever returned (scheduled posts go live automatically at their date).
 */
import "server-only";
import { getAdsRuntime } from "./ads";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, asc, count, desc, eq, gt, inArray, isNull, lt, lte, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { categories, media, menuItems, menus, pages, postAuthors, postCategories, postTags, posts, series, tags, themeSettings, themes, users, widgets } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { postPath, type PermalinkStructure } from "@/lib/permalink";
import type { PublicSite } from "@/lib/tenant";
import { getAdminContext } from "@/lib/rbac";
import { themeConfigSchema, type CategoryInfo, type SiteDirectory, type MenuLink, type PostCardData, type SiteContext, type ThemeConfig, type WidgetData } from "@/themes/types";
import { THEME_MANIFESTS } from "@/themes/manifests";
import { getBlockHtml } from "@/modules/blocks/service";
import { listTranslations } from "@/modules/content/translations";
import { publicCache } from "@/lib/public-cache";
import { correctWords, likePattern, searchWords } from "@/lib/search";

export const THEME_PREVIEW_COOKIE = "cms_theme_preview";

export const isLive = () => and(inArray(posts.status, ["published", "scheduled"]), lte(posts.publishedAt, sql`now()`));

/* ---------------- Theme resolution ---------------- */

export const resolveTheme = cache(async (site: PublicSite): Promise<{ key: string; codeTheme: string; config: ThemeConfig; previewing: boolean }> => {
  let key = site.themeKey;
  let previewing = false;
  const preview = (await cookies()).get(THEME_PREVIEW_COOKIE)?.value;
  if (preview && preview !== key) {
    const ctx = await getAdminContext();
    if (ctx?.can("themes.manage") && ctx.site.id === site.id) { key = preview; previewing = true; }
  }
  return { key, previewing, ...(await themeConfigFor(site.id, key)) };
});

const themeConfigFor = publicCache("theme-config", async (siteId: string, key: string): Promise<{ codeTheme: string; config: ThemeConfig }> => {
  const [row] = await db.select().from(themes).where(eq(themes.key, key));
  const codeTheme = row?.baseTheme ?? (THEME_MANIFESTS.some((m) => m.key === key) ? key : "default");
  const base = THEME_MANIFESTS.find((m) => m.key === codeTheme)?.defaults ?? {};
  const uploaded = (row?.manifest as { defaults?: Partial<ThemeConfig> } | undefined)?.defaults ?? {};
  const [saved] = await db.select().from(themeSettings).where(and(eq(themeSettings.siteId, siteId), eq(themeSettings.themeKey, key)));
  const parsed = themeConfigSchema.safeParse({ ...base, ...(row?.baseTheme ? uploaded : {}), ...(saved?.settings ?? {}) });
  return { codeTheme, config: parsed.success ? parsed.data : themeConfigSchema.parse(base) };
});

/* ---------------- Post cards ---------------- */

const cardSelect = {
  id: posts.id, title: posts.title, slug: posts.slug, excerpt: posts.excerpt, publishedAt: posts.publishedAt, viewCount: posts.viewCount,
  authorName: users.name, authorUsername: users.username,
  imgUrl: media.url, imgAlt: media.alt, imgW: media.width, imgH: media.height,
  readingMinutes: sql<number>`greatest(1, round(coalesce(array_length(regexp_split_to_array(btrim(regexp_replace(${posts.content}, '<[^>]+>', ' ', 'g')), '\\s+'), 1), 0) / 200.0))::int`,
};

async function toCards(rows: { id: string; title: string; slug: string; excerpt: string | null; publishedAt: Date | null; viewCount: number; authorName: string | null; authorUsername: string | null; imgUrl: string | null; imgAlt: string | null; imgW: number | null; imgH: number | null; readingMinutes: number }[], permalink: PermalinkStructure): Promise<PostCardData[]> {
  const ids = rows.map((r) => r.id);
  const cats = ids.length
    ? await db.select({ postId: postCategories.postId, name: categories.name, slug: categories.slug }).from(postCategories).innerJoin(categories, eq(categories.id, postCategories.categoryId)).where(inArray(postCategories.postId, ids))
    : [];
  return rows.map((r) => ({
    id: r.id, title: r.title, slug: r.slug, excerpt: r.excerpt, publishedAt: r.publishedAt, viewCount: r.viewCount,
    url: postPath(r, permalink),
    author: r.authorName ? { name: r.authorName, username: r.authorUsername! } : null,
    featuredImage: r.imgUrl ? { url: r.imgUrl, alt: r.imgAlt, width: r.imgW, height: r.imgH } : null,
    categories: cats.filter((c) => c.postId === r.id).map(({ name, slug }) => ({ name, slug })),
    readingMinutes: Number(r.readingMinutes) || 1,
  }));
}

export type PostQuery = {
  siteId: string;
  page?: number;
  perPage?: number;
  categoryIds?: string[];
  tagId?: string;
  authorId?: string;
  q?: string;
  year?: number;
  month?: number;
  orderBy?: "latest" | "popular";
  excludeIds?: string[];
  featured?: boolean;
};

/** Live posts for listings. Shared between requests except for searches (endless distinct keys). */
export async function listPublishedPosts(qy: PostQuery) {
  return qy.q ? searchPublishedPosts(qy, qy.q) : cachedPublishedPosts(qy);
}

/** Words used in titles, tags and categories: what misspelled searches are corrected to. */
const searchVocabulary = publicCache("search-vocabulary", async (siteId: string) => {
  const [t, g, c] = await Promise.all([
    db.select({ s: posts.title }).from(posts).where(and(eq(posts.siteId, siteId), isLive(), isNull(posts.deletedAt))).orderBy(desc(posts.publishedAt)).limit(2000),
    db.select({ s: tags.name }).from(tags).where(eq(tags.siteId, siteId)).limit(2000),
    db.select({ s: categories.name }).from(categories).where(eq(categories.siteId, siteId)),
  ]);
  return [...new Set([...t, ...g, ...c].flatMap((r) => searchWords(r.s, 50)))];
});

/** Every word must match; if nothing does, try corrected spelling, then any single word. */
async function searchPublishedPosts(qy: PostQuery, q: string) {
  const words = searchWords(q);
  if (!words.length) return { posts: [], total: 0, page: 1, totalPages: 1, corrected: null };
  const exact = await queryPublishedPosts(qy, { words, mode: "all" });
  if (exact.total) return { ...exact, corrected: null };
  const fixed = correctWords(words, await searchVocabulary(qy.siteId));
  if (fixed) {
    const r = await queryPublishedPosts(qy, { words: fixed, mode: "all" });
    if (r.total) return { ...r, corrected: fixed.join(" ") };
  }
  if (words.length < 2) return { ...exact, corrected: null };
  const any = await queryPublishedPosts(qy, { words: fixed ?? words, mode: "any" });
  return { ...any, corrected: any.total && fixed ? fixed.join(" ") : null };
}

/** Relevance: title counts most, then tags and categories, the excerpt, and the text (without HTML tags). */
function searchSql(s: { words: string[]; mode: "all" | "any" }) {
  const per = s.words.map((w) => {
    const like = likePattern(w);
    return sql`(
      (case when ${posts.title} ilike ${like} then 10 else 0 end) +
      (case when exists (select 1 from post_tags pt join tags tg on tg.id = pt.tag_id where pt.post_id = ${posts.id} and tg.name ilike ${like})
         or exists (select 1 from post_categories pc join categories ct on ct.id = pc.category_id where pc.post_id = ${posts.id} and ct.name ilike ${like}) then 5 else 0 end) +
      (case when ${posts.excerpt} ilike ${like} then 3 else 0 end) +
      (case when regexp_replace(${posts.content}, '<[^>]+>', ' ', 'g') ilike ${like} then 1 else 0 end))`;
  });
  const phrase = sql`(case when ${posts.title} ilike ${likePattern(s.words.join(" "))} then 20 else 0 end)`;
  return {
    where: s.mode === "all" ? and(...per.map((p) => sql`${p} > 0`)) : or(...per.map((p) => sql`${p} > 0`)),
    score: sql`(${sql.join([phrase, ...per], sql` + `)})`,
  };
}

const cachedPublishedPosts = publicCache("posts-list", (qy: PostQuery) => queryPublishedPosts(qy));

async function queryPublishedPosts(qy: PostQuery, search?: { words: string[]; mode: "all" | "any" }) {
  const settings = await getSettings(qy.siteId);
  const perPage = qy.perPage ?? settings.reading.postsPerPage;
  const page = Math.max(1, qy.page ?? 1);
  const conds: (SQL | undefined)[] = [eq(posts.siteId, qy.siteId), isLive(), isNull(posts.deletedAt)];
  if (qy.categoryIds?.length) conds.push(inArray(posts.id, db.select({ id: postCategories.postId }).from(postCategories).where(inArray(postCategories.categoryId, qy.categoryIds))));
  if (qy.tagId) conds.push(inArray(posts.id, db.select({ id: postTags.postId }).from(postTags).where(eq(postTags.tagId, qy.tagId))));
  if (qy.authorId) conds.push(eq(posts.authorId, qy.authorId));
  if (qy.featured) conds.push(eq(posts.isFeatured, true));
  if (qy.excludeIds?.length) conds.push(sql`${posts.id} not in (${sql.join(qy.excludeIds.map((i) => sql`${i}`), sql`, `)})`);
  const found = search ? searchSql(search) : null;
  if (found) conds.push(found.where);
  if (qy.year) conds.push(sql`extract(year from ${posts.publishedAt}) = ${qy.year}`);
  if (qy.month) conds.push(sql`extract(month from ${posts.publishedAt}) = ${qy.month}`);
  const where = and(...conds);

  const [rows, [{ total }]] = await Promise.all([
    db
      .select(cardSelect)
      .from(posts)
      .leftJoin(users, eq(users.id, posts.authorId))
      .leftJoin(media, eq(media.id, posts.featuredImageId))
      .where(where)
      .orderBy(...(found ? [desc(found.score)] : []), qy.orderBy === "popular" ? desc(posts.viewCount) : desc(posts.publishedAt))
      .limit(perPage)
      .offset((page - 1) * perPage),
    db.select({ total: count() }).from(posts).where(where),
  ]);
  return { posts: await toCards(rows, settings.writing.permalinkStructure), total, page, totalPages: Math.max(1, Math.ceil(total / perPage)) };
}

/** A live post by slug; previews (`includeDrafts`) always read the database. */
export async function getPublishedPost(siteId: string, slug: string, opts: { includeDrafts?: boolean; id?: string } = {}) {
  return opts.includeDrafts ? queryPost(siteId, slug, opts) : cachedPost(siteId, slug, opts);
}
const cachedPost = publicCache("post", (siteId: string, slug: string, opts: { id?: string }) => queryPost(siteId, slug, opts));

async function queryPost(siteId: string, slug: string, opts: { includeDrafts?: boolean; id?: string }) {
  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.siteId, siteId), opts.id ? eq(posts.id, opts.id) : eq(posts.slug, slug), opts.includeDrafts ? ne(posts.status, "trash") : isLive()));
  if (!post) return null;
  const settings = await getSettings(siteId);
  const [author] = await db.select({ name: users.name, username: users.username, bio: users.bio, avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, post.authorId));
  const [img] = post.featuredImageId ? await db.select().from(media).where(eq(media.id, post.featuredImageId)) : [];
  const cats = await db.select({ id: categories.id, name: categories.name, slug: categories.slug, parentId: categories.parentId }).from(postCategories).innerJoin(categories, eq(categories.id, postCategories.categoryId)).where(eq(postCategories.postId, post.id));
  const tagRows = await db.select({ id: tags.id, name: tags.name, slug: tags.slug }).from(postTags).innerJoin(tags, eq(tags.id, postTags.tagId)).where(eq(postTags.postId, post.id));
  const coAuthors = await db.select({ name: users.name, username: users.username }).from(postAuthors).innerJoin(users, eq(users.id, postAuthors.userId)).where(and(eq(postAuthors.postId, post.id), isNull(users.deletedAt))).orderBy(asc(postAuthors.position));
  return {
    post,
    author,
    coAuthors,
    image: img ?? null,
    categories: cats,
    tags: tagRows,
    url: postPath(post, settings.writing.permalinkStructure),
    translations: settings.languages.enabled ? await listTranslations("post", siteId, post.translationGroup, post.id) : [],
  };
}

export const getRelatedPosts = publicCache("related", async function getRelatedPosts(siteId: string, postId: string, categoryIds: string[], tagIds: string[], limit: number = 3, excludeIds: string[] = []) {
  const settings = await getSettings(siteId);
  const score = sql<number>`(
            (select count(*) from post_categories pc where pc.post_id = ${posts.id} and pc.category_id in (${categoryIds.length ? sql.join(categoryIds.map((c) => sql`${c}`), sql`, `) : sql`null`})) * 2 +
            (select count(*) from post_tags pt where pt.post_id = ${posts.id} and pt.tag_id in (${tagIds.length ? sql.join(tagIds.map((t) => sql`${t}`), sql`, `) : sql`null`})))`;
  // Only posts that share a category or tag: score 0 is not "related".
  const related = categoryIds.length || tagIds.length
    ? await db
        .select(cardSelect)
        .from(posts)
        .leftJoin(users, eq(users.id, posts.authorId))
        .leftJoin(media, eq(media.id, posts.featuredImageId))
        .where(and(eq(posts.siteId, siteId), isLive(), isNull(posts.deletedAt), notInArray(posts.id, [postId, ...excludeIds]), sql`${score} > 0`))
        .orderBy(desc(score), desc(posts.publishedAt))
        .limit(limit)
    : [];
  return toCards(related, settings.writing.permalinkStructure);
});

/** "Baca juga": newest posts that share a category with this one, in the same language. */
export const getReadAlso = publicCache("read-also", async function getReadAlso(siteId: string, postId: string, categoryIds: string[], language: string | null, limit: number) {
  if (!categoryIds.length) return [];
  const settings = await getSettings(siteId);
  const rows = await db
    .select({ id: posts.id, title: posts.title, slug: posts.slug, publishedAt: posts.publishedAt })
    .from(posts)
    .where(and(
      eq(posts.siteId, siteId), isLive(), isNull(posts.deletedAt), ne(posts.id, postId),
      sql`${posts.language} is not distinct from ${language}`,
      inArray(posts.id, db.select({ id: postCategories.postId }).from(postCategories).where(inArray(postCategories.categoryId, categoryIds))),
    ))
    .orderBy(desc(posts.publishedAt))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, title: r.title, url: postPath(r, settings.writing.permalinkStructure) }));
});

/** Live posts of a series, in order. */
export const getSeries = publicCache("series", async function getSeries(siteId: string, seriesId: string) {
  const [s] = await db.select({ name: series.name }).from(series).where(and(eq(series.id, seriesId), eq(series.siteId, siteId)));
  if (!s) return null;
  const settings = await getSettings(siteId);
  const rows = await db
    .select({ id: posts.id, title: posts.title, slug: posts.slug, publishedAt: posts.publishedAt })
    .from(posts)
    .where(and(eq(posts.siteId, siteId), eq(posts.seriesId, seriesId), isLive(), isNull(posts.deletedAt)))
    .orderBy(asc(posts.seriesPart), asc(posts.publishedAt));
  return { name: s.name, items: rows.map((r) => ({ id: r.id, title: r.title, url: postPath(r, settings.writing.permalinkStructure) })) };
});

/** Previous (older) and next (newer) live posts, for single-post navigation. */
export const getAdjacentPosts = publicCache("adjacent", async function getAdjacentPosts(siteId: string, postId: string, publishedAt: Date | null) {
  if (!publishedAt) return { prev: null, next: null };
  const settings = await getSettings(siteId);
  const pick = { id: posts.id, title: posts.title, slug: posts.slug, publishedAt: posts.publishedAt };
  const base = and(eq(posts.siteId, siteId), isLive(), isNull(posts.deletedAt), ne(posts.id, postId));
  const [[prev], [next]] = await Promise.all([
    db.select(pick).from(posts).where(and(base, lt(posts.publishedAt, publishedAt))).orderBy(desc(posts.publishedAt)).limit(1),
    db.select(pick).from(posts).where(and(base, gt(posts.publishedAt, publishedAt))).orderBy(asc(posts.publishedAt)).limit(1),
  ]);
  const to = (r?: typeof prev) => (r ? { title: r.title, url: postPath(r, settings.writing.permalinkStructure) } : null);
  return { prev: to(prev), next: to(next) };
});

const liveCount = (col: string) =>
  sql<number>`(select count(*)::int from post_categories pc join posts p on p.id = pc.post_id where pc.category_id = ${sql.raw(col)} and p.status in ('published','scheduled') and p.published_at <= now() and p.deleted_at is null)`;

export const getCategoryInfos = cache(publicCache("category-infos", async (siteId: string): Promise<CategoryInfo[]> =>
  db
    .select({ id: categories.id, name: categories.name, slug: categories.slug, description: categories.description, parentId: categories.parentId, count: liveCount('"categories"."id"') })
    .from(categories)
    .where(eq(categories.siteId, siteId))
    .orderBy(asc(categories.name)),
));

/** Data for the `/category` index: every category with its newest posts. */
export const getCategoriesIndex = publicCache("categories-index", async function getCategoriesIndex(siteId: string, perCategory: number = 3) {
  const settings = await getSettings(siteId);
  const cats = await getCategoryInfos(siteId);
  return Promise.all(
    cats.map(async (c) => {
      const rows = await db
        .select({ id: posts.id, title: posts.title, slug: posts.slug, publishedAt: posts.publishedAt })
        .from(posts)
        .innerJoin(postCategories, eq(postCategories.postId, posts.id))
        .where(and(eq(postCategories.categoryId, c.id), eq(posts.siteId, siteId), isLive(), isNull(posts.deletedAt)))
        .orderBy(desc(posts.publishedAt))
        .limit(perCategory);
      return { ...c, latest: rows.map((r) => ({ title: r.title, publishedAt: r.publishedAt, url: postPath(r, settings.writing.permalinkStructure) })) };
    }),
  );
});

const getDirectory = cache(publicCache("directory", async (siteId: string): Promise<SiteDirectory> => {
  const live = and(eq(posts.siteId, siteId), isLive(), isNull(posts.deletedAt));
  const [cats, popularTags, recent, [owner], [{ total }]] = await Promise.all([
    getCategoryInfos(siteId),
    db
      .select({ name: tags.name, slug: tags.slug, count: sql<number>`count(${postTags.postId})::int` })
      .from(tags)
      .innerJoin(postTags, eq(postTags.tagId, tags.id))
      .innerJoin(posts, eq(posts.id, postTags.postId))
      .where(and(eq(tags.siteId, siteId), live))
      .groupBy(tags.id, tags.name, tags.slug)
      .orderBy(desc(sql`count(${postTags.postId})`), asc(tags.name))
      .limit(12),
    listPublishedPosts({ siteId, perPage: 4 }),
    db
      .select({ name: users.name, username: users.username, avatarUrl: users.avatarUrl, bio: users.bio })
      .from(posts)
      .innerJoin(users, eq(users.id, posts.authorId))
      .where(live)
      .groupBy(users.id, users.name, users.username, users.avatarUrl, users.bio)
      .orderBy(desc(sql`count(*)`))
      .limit(1),
    db.select({ total: count() }).from(posts).where(live),
  ]);
  return { totalPosts: total, categories: cats, popularTags, recentPosts: recent.posts, owner: owner ?? null };
}));

/** A live page by slug; previews always read the database. */
export async function getPublishedPage(siteId: string, slug: string, opts: { includeDrafts?: boolean; id?: string } = {}) {
  return opts.includeDrafts ? queryPage(siteId, slug, opts) : cachedPage(siteId, slug, opts);
}
const cachedPage = publicCache("page", (siteId: string, slug: string, opts: { id?: string }) => queryPage(siteId, slug, opts));

async function queryPage(siteId: string, slug: string, opts: { includeDrafts?: boolean; id?: string }) {
  const [page] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.siteId, siteId), opts.id ? eq(pages.id, opts.id) : eq(pages.slug, slug), opts.includeDrafts ? ne(pages.status, "trash") : and(inArray(pages.status, ["published", "scheduled"]), lte(pages.publishedAt, sql`now()`))));
  if (!page) return null;
  const [img] = page.featuredImageId ? await db.select().from(media).where(eq(media.id, page.featuredImageId)) : [];
  const [parent] = page.parentId ? await db.select({ title: pages.title, slug: pages.slug }).from(pages).where(eq(pages.id, page.parentId)) : [];
  const { languages } = await getSettings(siteId);
  const translations = languages.enabled ? await listTranslations("page", siteId, page.translationGroup, page.id) : [];
  return { page, image: img ?? null, parent: parent ?? null, translations };
}

/* ---------------- Site context (layout data) ---------------- */

function buildTree(items: { id: string; parentId: string | null; label: string; url: string; openInNewTab: boolean }[]): MenuLink[] {
  const map = new Map<string, MenuLink>(items.map((i) => [i.id, { id: i.id, label: i.label, url: i.url, openInNewTab: i.openInNewTab, children: [] }]));
  const roots: MenuLink[] = [];
  for (const i of items) {
    const node = map.get(i.id)!;
    if (i.parentId && map.has(i.parentId)) map.get(i.parentId)!.children.push(node);
    else roots.push(node);
  }
  return roots;
}

const menuFor = publicCache("menu", async (siteId: string, location: string) => {
  const [menu] = await db.select().from(menus).where(and(eq(menus.siteId, siteId), eq(menus.location, location))).limit(1);
  if (!menu) return [];
  const items = await db.select().from(menuItems).where(eq(menuItems.menuId, menu.id)).orderBy(asc(menuItems.sortOrder));
  return buildTree(items);
});

const resolveWidgets = publicCache("widgets", async (siteId: string, area: string, social: { network: string; url: string }[]): Promise<WidgetData[]> => {
  const rows = await db.select().from(widgets).where(and(eq(widgets.siteId, siteId), eq(widgets.area, area), eq(widgets.isActive, true))).orderBy(asc(widgets.sortOrder));
  const out: WidgetData[] = [];
  for (const w of rows) {
    const n = Number((w.settings as { count?: number }).count ?? 5);
    switch (w.type) {
      case "search":
        out.push({ id: w.id, type: "search", title: w.title });
        break;
      case "recent_posts":
      case "popular_posts":
        out.push({ id: w.id, type: w.type, title: w.title, posts: (await listPublishedPosts({ siteId, perPage: n, orderBy: w.type === "popular_posts" ? "popular" : "latest" })).posts });
        break;
      case "categories": {
        const cats = await db
          .select({ name: categories.name, slug: categories.slug, count: sql<number>`(select count(*)::int from post_categories pc join posts p on p.id = pc.post_id where pc.category_id = "categories"."id" and p.status in ('published','scheduled') and p.published_at <= now())` })
          .from(categories)
          .where(eq(categories.siteId, siteId))
          .orderBy(asc(categories.name));
        out.push({ id: w.id, type: "categories", title: w.title, categories: cats });
        break;
      }
      case "tags": {
        const t = await db.select({ name: tags.name, slug: tags.slug }).from(tags).where(eq(tags.siteId, siteId)).orderBy(asc(tags.name)).limit(40);
        out.push({ id: w.id, type: "tags", title: w.title, tags: t });
        break;
      }
      case "social":
        out.push({ id: w.id, type: "social", title: w.title, links: social });
        break;
      case "html":
        out.push({ id: w.id, type: "html", title: w.title, html: String((w.settings as { html?: string }).html ?? "") });
        break;
      case "block": {
        const id = String((w.settings as { blockId?: string }).blockId ?? "");
        const html = /^[0-9a-f-]{36}$/i.test(id) ? await getBlockHtml(siteId, id) : null;
        if (html) out.push({ id: w.id, type: "html", title: w.title, html });
        break;
      }
    }
  }
  return out;
});

export const getSiteContext = cache(async (site: PublicSite): Promise<SiteContext & { themeKey: string; codeTheme: string; previewing: boolean }> => {
  const settings = await getSettings(site.id);
  const theme = await resolveTheme(site);
  const social = Object.entries(settings.social).filter(([, url]) => url).map(([network, url]) => ({ network, url: url as string }));
  const [headerMenu, footerMenu, sidebarWidgets, footerWidgets] = await Promise.all([
    menuFor(site.id, "header"),
    menuFor(site.id, "footer"),
    resolveWidgets(site.id, "sidebar", social),
    resolveWidgets(site.id, "footer", social),
  ]);
  return {
    siteId: site.id,
    name: settings.general.siteName,
    tagline: settings.general.tagline,
    logoUrl: settings.general.logoUrl,
    logoDarkUrl: settings.general.logoDarkUrl,
    contactEmail: settings.general.contactEmail,
    baseUrl: settings.general.siteUrl || site.baseUrl,
    language: settings.general.language,
    dateFormat: settings.general.dateFormat,
    config: theme.config,
    headerMenu,
    footerMenu,
    sidebarWidgets,
    footerWidgets,
    social,
    directory: await getDirectory(site.id),
    themeKey: theme.key,
    codeTheme: theme.codeTheme,
    previewing: theme.previewing,
    ads: theme.previewing ? null : await getAdsRuntime(site.id),
  };
});
