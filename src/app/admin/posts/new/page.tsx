import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { getPublicBaseUrl } from "@/lib/site-url";
import { listCategoriesTree, listSiteAuthors } from "@/modules/content/queries";
import { listReviewers } from "@/modules/content/editorial";
import { PostEditor } from "../post-editor";

export const metadata = { title: "Artikel Baru" };

export default async function NewPostPage() {
  const ctx = await requireAdmin("posts.create");
  const [cats, authors, settings, reviewers] = await Promise.all([listCategoriesTree(ctx.site.id), listSiteAuthors(ctx.site.id), getSettings(ctx.site.id), listReviewers(ctx.site.id)]);
  return (
    <PostEditor
      initial={{
        title: "", slug: "", content: "", excerpt: "", status: "draft", publishedAt: null,
        categoryIds: settings.writing.defaultCategoryId ? [settings.writing.defaultCategoryId] : [],
        tags: [], allowComments: settings.comments.enabled, isFeatured: false, authorId: ctx.user.id, assigneeId: null, coAuthorIds: [],
        seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false },
      }}
      featuredImage={null}
      categories={cats}
      authors={authors}
      reviewers={reviewers}
      notes={[]}
      currentUserId={ctx.user.id}
      canEditCoAuthors
      revisions={[]}
      canPublish={ctx.can("posts.publish")}
      canChangeAuthor={ctx.can("posts.edit_any")}
      autosaveSeconds={settings.writing.autosaveSeconds}
      siteUrl={await getPublicBaseUrl(ctx.site.id)}
      permalink={settings.writing.permalinkStructure}
    />
  );
}
