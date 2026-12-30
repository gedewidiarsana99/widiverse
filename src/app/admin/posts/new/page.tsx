import { requireAdmin } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { getPublicBaseUrl } from "@/lib/site-url";
import { listCategoriesTree, listSeries, listSiteAuthors } from "@/modules/content/queries";
import { listReviewers } from "@/modules/content/editorial";
import { getPostForEdit } from "@/modules/content/queries";
import { siteLanguages, translationPanelData } from "@/modules/content/translations";
import { PostEditor } from "../post-editor";

export const metadata = { title: "Artikel Baru" };

export default async function NewPostPage({ searchParams }: { searchParams: Promise<{ translate?: string }> }) {
  const ctx = await requireAdmin("posts.create");
  const [seriesList, cats, authors, settings, reviewers] = await Promise.all([listSeries(ctx.site.id), listCategoriesTree(ctx.site.id), listSiteAuthors(ctx.site.id), getSettings(ctx.site.id), listReviewers(ctx.site.id)]);
  // "Buat terjemahan": start from a copy of the source post, linked to it.
  const from = (await searchParams).translate;
  const src = from && /^[0-9a-f-]{36}$/i.test(from) ? await getPostForEdit(ctx.site.id, from) : null;
  const source = src && (src.post.status === "published" || src.post.authorId === ctx.user.id || ctx.can("posts.edit_any")) ? src : null;
  const langs = await siteLanguages(ctx.site.id);
  const targetLang = source ? langs.all.find((l) => l !== (source.post.language || langs.main)) ?? null : null;
  return (
    <PostEditor
      initial={{
        title: source?.post.title ?? "", slug: "", content: source?.post.content ?? "", excerpt: source?.post.excerpt ?? "", status: "draft", publishedAt: null,
        categoryIds: source ? source.categoryIds : settings.writing.defaultCategoryId ? [settings.writing.defaultCategoryId] : [],
        tags: source?.tags ?? [],
        language: targetLang === langs.main ? null : targetLang, translationOf: source?.post.id, allowComments: settings.comments.enabled, isFeatured: false, authorId: ctx.user.id, assigneeId: null, coAuthorIds: [], seriesName: "", seriesPart: 1,
        seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false },
      }}
      featuredImage={source?.featuredImage ?? null}
      categories={cats}
      authors={authors}
      series={seriesList}
      reviewers={reviewers}
      notes={[]}
      currentUserId={ctx.user.id}
      canEditCoAuthors
      revisions={[]}
      canCreateCategory={ctx.can("taxonomy.manage")}
      canPublish={ctx.can("posts.publish")}
      canChangeAuthor={ctx.can("posts.edit_any")}
      autosaveSeconds={settings.writing.autosaveSeconds}
      siteUrl={await getPublicBaseUrl(ctx.site.id)}
      permalink={settings.writing.permalinkStructure}
      translations={await translationPanelData("post", ctx.site.id, undefined, null)}
    />
  );
}
