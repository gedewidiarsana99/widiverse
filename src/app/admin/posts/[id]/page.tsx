import { notFound, forbidden } from "next/navigation";
import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { getPublicBaseUrl } from "@/lib/site-url";
import { getPostForEdit, listCategoriesTree, listSiteAuthors } from "@/modules/content/queries";
import { PostEditor } from "../post-editor";

export const metadata = { title: "Edit Artikel" };

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAdmin("posts.create");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getPostForEdit(ctx.site.id, id);
  if (!data) notFound();
  const { post } = data;
  if (post.authorId !== ctx.user.id && !ctx.can("posts.edit_any")) forbidden();

  const [cats, authors, settings] = await Promise.all([listCategoriesTree(ctx.site.id), listSiteAuthors(ctx.site.id), getSettings(ctx.site.id)]);
  return (
    <PostEditor
      key={post.id}
      initial={{
        id: post.id, title: post.title, slug: post.slug, content: post.content, excerpt: post.excerpt ?? "", status: post.status === "trash" ? "draft" : post.status,
        publishedAt: post.publishedAt?.toISOString() ?? null, categoryIds: data.categoryIds, tags: data.tags, allowComments: post.allowComments,
        isFeatured: post.isFeatured, authorId: post.authorId,
        seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, ...post.seo },
      }}
      featuredImage={data.featuredImage}
      categories={cats}
      authors={authors}
      revisions={data.revisions}
      canPublish={ctx.can("posts.publish")}
      canChangeAuthor={ctx.can("posts.edit_any")}
      autosaveSeconds={settings.writing.autosaveSeconds}
      siteUrl={await getPublicBaseUrl(ctx.site.id)}
      permalink={settings.writing.permalinkStructure}
    />
  );
}
