import { notFound, forbidden } from "next/navigation";
import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { getPublicBaseUrl } from "@/lib/site-url";
import { getPostForEdit, listCategoriesTree, listSeries, listSiteAuthors } from "@/modules/content/queries";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { postNotes, users } from "@/db/schema";
import { coAuthorsOf, listReviewers } from "@/modules/content/editorial";
import { translationPanelData } from "@/modules/content/translations";
import { PostEditor } from "../post-editor";

export const metadata = { title: "Edit Artikel" };

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin("posts.create");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getPostForEdit(ctx.site.id, id);
  if (!data) notFound();
  const { post } = data;
  const coAuthors = await coAuthorsOf(post.id);
  if (post.authorId !== ctx.user.id && !ctx.can("posts.edit_any") && !coAuthors.some((c) => c.id === ctx.user.id)) forbidden();

  const [seriesList, cats, authors, settings, reviewers, notes] = await Promise.all([
    listSeries(ctx.site.id),
    listCategoriesTree(ctx.site.id), listSiteAuthors(ctx.site.id), getSettings(ctx.site.id), listReviewers(ctx.site.id),
    db.select({ id: postNotes.id, body: postNotes.body, createdAt: postNotes.createdAt, userId: postNotes.userId, userName: users.name })
      .from(postNotes).leftJoin(users, eq(users.id, postNotes.userId)).where(eq(postNotes.postId, post.id)).orderBy(asc(postNotes.createdAt)),
  ]);
  return (
    <PostEditor
      key={post.id}
      initial={{
        id: post.id, title: post.title, slug: post.slug, content: post.content, excerpt: post.excerpt ?? "", status: post.status === "trash" ? "draft" : post.status,
        publishedAt: post.publishedAt?.toISOString() ?? null, categoryIds: data.categoryIds, tags: data.tags, allowComments: post.allowComments,
        isFeatured: post.isFeatured, authorId: post.authorId, assigneeId: post.assigneeId, coAuthorIds: coAuthors.map((c) => c.id), language: post.language,
        seriesName: seriesList.find((s) => s.id === post.seriesId)?.name ?? "", seriesPart: post.seriesPart,
        seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, ...post.seo },
      }}
      featuredImage={data.featuredImage}
      categories={cats}
      authors={authors}
      series={seriesList}
      reviewers={reviewers}
      notes={notes}
      currentUserId={ctx.user.id}
      canEditCoAuthors={post.authorId === ctx.user.id || ctx.can("posts.edit_any")}
      revisions={data.revisions}
      canCreateCategory={ctx.can("taxonomy.manage")}
      canPublish={ctx.can("posts.publish")}
      canChangeAuthor={ctx.can("posts.edit_any")}
      autosaveSeconds={settings.writing.autosaveSeconds}
      siteUrl={await getPublicBaseUrl(ctx.site.id)}
      permalink={settings.writing.permalinkStructure}
      translations={await translationPanelData("post", ctx.site.id, post.id, post.translationGroup)}
    />
  );
}
