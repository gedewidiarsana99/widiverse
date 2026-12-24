/** Read-side queries for the admin. All scoped by site id. */
import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, media, pages, postAuthors, postCategories, postRevisions, postTags, posts, series, tags, users, siteMembers, roles } from "@/db/schema";

export type PostListFilter = {
  siteId: string; status?: string; q?: string; categoryId?: string; authorId?: string; page?: number; perPage?: number;
  /** Posts this user writes, co-writes or reviews. */
  involving?: string;
  /** Posts assigned to this reviewer. */
  assignedTo?: string;
};

export async function listPostsAdmin(f: PostListFilter) {
  const perPage = f.perPage ?? 20;
  const page = Math.max(1, f.page ?? 1);
  const where = and(
    eq(posts.siteId, f.siteId),
    f.status && f.status !== "all" ? eq(posts.status, f.status as "draft") : ne(posts.status, "trash"),
    f.q ? ilike(posts.title, `%${f.q}%`) : undefined,
    f.authorId ? eq(posts.authorId, f.authorId) : undefined,
    f.involving ? or(eq(posts.authorId, f.involving), eq(posts.assigneeId, f.involving), inArray(posts.id, db.select({ id: postAuthors.postId }).from(postAuthors).where(eq(postAuthors.userId, f.involving)))) : undefined,
    f.assignedTo ? eq(posts.assigneeId, f.assignedTo) : undefined,
    f.categoryId ? inArray(posts.id, db.select({ id: postCategories.postId }).from(postCategories).where(eq(postCategories.categoryId, f.categoryId))) : undefined,
  );
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: posts.id, title: posts.title, slug: posts.slug, status: posts.status, publishedAt: posts.publishedAt, updatedAt: posts.updatedAt,
        viewCount: posts.viewCount, authorId: posts.authorId, authorName: users.name,
        comments: sql<number>`(select count(*)::int from comments c where c.post_id = ${posts.id} and c.status = 'approved')`,
      })
      .from(posts)
      .innerJoin(users, eq(users.id, posts.authorId))
      .where(where)
      .orderBy(desc(sql`coalesce(${posts.publishedAt}, ${posts.updatedAt})`))
      .limit(perPage)
      .offset((page - 1) * perPage),
    db.select({ total: count() }).from(posts).where(where),
  ]);
  const ids = rows.map((r) => r.id);
  const cats = ids.length
    ? await db.select({ postId: postCategories.postId, name: categories.name }).from(postCategories).innerJoin(categories, eq(categories.id, postCategories.categoryId)).where(inArray(postCategories.postId, ids))
    : [];
  return {
    rows: rows.map((r) => ({ ...r, categories: cats.filter((c) => c.postId === r.id).map((c) => c.name) })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
  };
}

export async function postStatusCounts(siteId: string) {
  const rows = await db.select({ status: posts.status, n: count() }).from(posts).where(eq(posts.siteId, siteId)).groupBy(posts.status);
  const map = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Record<string, number>;
  map.all = rows.filter((r) => r.status !== "trash").reduce((a, r) => a + r.n, 0);
  return map;
}

export async function getPostForEdit(siteId: string, id: string) {
  const [post] = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.siteId, siteId)));
  if (!post) return null;
  const [catRows, tagRows, featured, revisions] = await Promise.all([
    db.select({ id: postCategories.categoryId }).from(postCategories).where(eq(postCategories.postId, id)),
    db.select({ name: tags.name }).from(postTags).innerJoin(tags, eq(tags.id, postTags.tagId)).where(eq(postTags.postId, id)),
    post.featuredImageId ? db.select({ id: media.id, url: media.url, alt: media.alt }).from(media).where(eq(media.id, post.featuredImageId)) : Promise.resolve([]),
    listRevisions(id),
  ]);
  return { post, categoryIds: catRows.map((c) => c.id), tags: tagRows.map((t) => t.name), featuredImage: featured[0] ?? null, revisions };
}

export async function listRevisions(entityId: string) {
  return db
    .select({ id: postRevisions.id, title: postRevisions.title, createdAt: postRevisions.createdAt, isAutosave: postRevisions.isAutosave, authorName: users.name })
    .from(postRevisions)
    .leftJoin(users, eq(users.id, postRevisions.authorId))
    .where(eq(postRevisions.entityId, entityId))
    .orderBy(desc(postRevisions.createdAt))
    .limit(30);
}

export async function getPageForEdit(siteId: string, id: string) {
  const [page] = await db.select().from(pages).where(and(eq(pages.id, id), eq(pages.siteId, siteId)));
  if (!page) return null;
  const featured = page.featuredImageId ? await db.select({ id: media.id, url: media.url, alt: media.alt }).from(media).where(eq(media.id, page.featuredImageId)) : [];
  return { page, featuredImage: featured[0] ?? null, revisions: await listRevisions(id) };
}

export async function listPagesAdmin(siteId: string, status?: string, q?: string) {
  return db
    .select({ id: pages.id, title: pages.title, slug: pages.slug, status: pages.status, template: pages.template, parentId: pages.parentId, updatedAt: pages.updatedAt, authorName: users.name })
    .from(pages)
    .innerJoin(users, eq(users.id, pages.authorId))
    .where(and(eq(pages.siteId, siteId), status && status !== "all" ? eq(pages.status, status as "draft") : ne(pages.status, "trash"), q ? ilike(pages.title, `%${q}%`) : undefined))
    .orderBy(asc(pages.menuOrder), asc(pages.title));
}

export async function listCategoriesTree(siteId: string) {
  const rows = await db
    .select({
      id: categories.id, name: categories.name, slug: categories.slug, parentId: categories.parentId, description: categories.description, imageId: categories.imageId,
      imageUrl: media.url,
      count: sql<number>`(select count(*)::int from post_categories pc where pc.category_id = ${categories.id})`,
    })
    .from(categories)
    .leftJoin(media, eq(media.id, categories.imageId))
    .where(eq(categories.siteId, siteId))
    .orderBy(asc(categories.name));
  // depth-first ordering with depth for indentation
  type Row = (typeof rows)[number] & { depth: number };
  const out: Row[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const r of rows.filter((x) => (x.parentId ?? null) === parent)) {
      out.push({ ...r, depth });
      walk(r.id, depth + 1);
    }
  };
  walk(null, 0);
  // orphans (parent deleted)
  for (const r of rows) if (!out.find((o) => o.id === r.id)) out.push({ ...r, depth: 0 });
  return out;
}

/** Series for the editor, with the number the next part would get. */
export async function listSeries(siteId: string) {
  return db
    .select({ id: series.id, name: series.name, nextPart: sql<number>`(select coalesce(max(p.series_part), 0) + 1 from posts p where p.series_id = "series"."id" and p.status <> 'trash')::int` })
    .from(series)
    .where(eq(series.siteId, siteId))
    .orderBy(asc(series.name));
}

export async function listSiteAuthors(siteId: string) {
  return db
    .select({ id: users.id, name: users.name })
    .from(siteMembers)
    .innerJoin(users, eq(users.id, siteMembers.userId))
    .innerJoin(roles, eq(roles.id, siteMembers.roleId))
    .where(and(eq(siteMembers.siteId, siteId), isNull(users.deletedAt), sql`${roles.level} >= 20`))
    .orderBy(asc(users.name));
}
