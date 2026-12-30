/** Shared rendering for single posts/pages (used by permalinks and previews). */
import "server-only";
import { getSiteContext, getRelatedPosts, getAdjacentPosts, getReadAlso, getSeries, type getPublishedPost, type getPublishedPage } from "./queries";
import { getThemeModule } from "@/themes/registry";
import type { PublicSite } from "@/lib/tenant";
import { Comments } from "@/components/site/comments";
import { ViewTracker } from "@/themes/shared/client";
import { jsonLd } from "@/modules/seo/metadata";
import { addInternalLinks } from "@/modules/seo/internal-links";
import { getSettings } from "@/lib/settings";
import { responsiveImages } from "@/modules/media/responsive";
import { readingTime } from "@/lib/utils";
import { injectContentAds } from "@/lib/ads";
import { applyContentPlugins, extractFaq, seriesHtml } from "@/lib/plugins";
import { expandBlocks } from "@/modules/blocks/service";
import { switcherHtml } from "@/modules/content/translations";
import { NewsletterForm } from "@/components/site/newsletter-form";
import { issueFormToken } from "@/lib/antispam";
import { AdsenseScript } from "@/components/site/ad-slot";
import { fieldsHtml, listPublishedEntries, type getPublishedEntry } from "@/modules/entries/queries";

type PostData = NonNullable<Awaited<ReturnType<typeof getPublishedPost>>>;
type PageData = NonNullable<Awaited<ReturnType<typeof getPublishedPage>>>;

export async function renderPost(site: PublicSite, d: PostData, opts: { preview?: boolean } = {}) {
  const ctx = await getSiteContext(site);
  const theme = getThemeModule(ctx.codeTheme);
  const settings = await getSettings(site.id);
  const categoryIds = d.categories.map((c) => c.id);
  const readAlso = settings.plugins.readAlso ? await getReadAlso(site.id, d.post.id, categoryIds, d.post.language, settings.plugins.readAlsoCount) : [];
  const [related, adjacent, inSeries] = await Promise.all([
    // Not the same links twice on one page.
    getRelatedPosts(site.id, d.post.id, categoryIds, d.tags.map((t) => t.id), 3, readAlso.map((r) => r.id)),
    getAdjacentPosts(site.id, d.post.id, d.post.publishedAt),
    d.post.seriesId ? getSeries(site.id, d.post.seriesId) : null,
  ]);
  const base = ctx.baseUrl.replace(/\/$/, "");
  const cat = d.categories[0];
  const breadcrumbs = [{ label: "Beranda", href: "/" }, ...(cat ? [{ label: cat.name, href: `/category/${cat.slug}` }] : []), { label: d.post.title }];
  const withBlocks = await expandBlocks(site.id, d.post.content);
  const linked = settings.seo.autoInternalLinks ? await addInternalLinks(site.id, d.post.id, withBlocks) : withBlocks;
  const linkedHtml = await responsiveImages(site.id, applyContentPlugins(linked, settings.plugins, { kind: "post", url: base + d.url, title: d.post.title, siteUrl: base, themeHasToc: ctx.codeTheme === "tekno", readAlso }), base, { firstEager: !d.image });
  const faq = extractFaq(withBlocks);
  // No ads in previews or on entries the author opted out (sensitive topics).
  const ads = !opts.preview && !d.post.seo.noAds ? ctx.ads : null;
  const contentHtml = switcherHtml(settings.languages.switcherLabel, d.translations) + seriesHtml(inSeries, d.post.id) + (ads ? injectContentAds(linkedHtml, ads) : linkedHtml);

  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: d.post.title,
      description: d.post.seo.description || d.post.excerpt || undefined,
      image: d.image ? [d.image.url.startsWith("http") ? d.image.url : base + d.image.url] : undefined,
      datePublished: d.post.publishedAt?.toISOString(),
      dateModified: d.post.updatedAt.toISOString(),
      author: d.author ? [d.author, ...d.coAuthors].map((a) => ({ "@type": "Person", name: a.name, url: `${base}/author/${a.username}` })) : undefined,
      publisher: { "@type": "Organization", name: ctx.name, logo: ctx.logoUrl ? { "@type": "ImageObject", url: ctx.logoUrl.startsWith("http") ? ctx.logoUrl : base + ctx.logoUrl } : undefined },
      mainEntityOfPage: { "@type": "WebPage", "@id": base + d.url },
      keywords: d.tags.map((t) => t.name).join(", ") || undefined,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbs.map((b, i) => ({ "@type": "ListItem", position: i + 1, name: b.label, item: b.href ? base + b.href : base + d.url })),
    },
    ...(faq.length
      ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }]
      : []),
  ];

  return (
    <div lang={d.post.language ?? undefined} style={{ display: "contents" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(schema)} />
      <AdsenseScript ads={ads} />
      {opts.preview && <div className="mb-6 rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">Mode pratinjau — status: {d.post.status}</div>}
      {theme.Single({
        site: ctx,
        post: {
          id: d.post.id, title: d.post.title, slug: d.post.slug, url: d.url, excerpt: d.post.excerpt, publishedAt: d.post.publishedAt, viewCount: d.post.viewCount,
          updatedAt: d.post.updatedAt, contentHtml, readingMinutes: readingTime(d.post.content),
          author: d.author ? { name: d.author.name, username: d.author.username, bio: d.author.bio, avatarUrl: d.author.avatarUrl } : null,
          coAuthors: d.coAuthors,
          featuredImage: d.image ? { url: d.image.url, alt: d.image.alt, width: d.image.width, height: d.image.height } : null,
          categories: d.categories.map(({ name, slug }) => ({ name, slug })),
          tags: d.tags.map(({ name, slug }) => ({ name, slug })),
        },
        related,
        adjacent,
        breadcrumbs,
        comments: opts.preview ? null : (
          <>
            {settings.newsletter.enabled && settings.newsletter.formAfterPost && (
              <div className="my-10"><NewsletterForm title={settings.newsletter.formTitle} text={settings.newsletter.formText} token={issueFormToken("newsletter")} /></div>
            )}
            <Comments siteId={site.id} postId={d.post.id} allow={d.post.allowComments} publishedAt={d.post.publishedAt} />
          </>
        ),
      })}
      {!opts.preview && <ViewTracker postId={d.post.id} />}
    </div>
  );
}

export async function renderPage(site: PublicSite, d: PageData, opts: { preview?: boolean } = {}) {
  const ctx = await getSiteContext(site);
  const theme = getThemeModule(ctx.codeTheme);
  const base = ctx.baseUrl.replace(/\/$/, "");
  const breadcrumbs = [{ label: "Beranda", href: "/" }, ...(d.parent ? [{ label: d.parent.title, href: `/${d.parent.slug}` }] : []), { label: d.page.title }];
  const ads = !opts.preview && !d.page.seo.noAds && ctx.ads?.showOnPages ? ctx.ads : null;
  const { plugins, languages } = await getSettings(site.id);
  const html = switcherHtml(languages.switcherLabel, d.translations) + applyContentPlugins(await expandBlocks(site.id, d.page.content), plugins, { kind: "page", url: `${base}/${d.page.slug}`, title: d.page.title, siteUrl: base, themeHasToc: ctx.codeTheme === "tekno" });
  const responsive = await responsiveImages(site.id, html, base, { firstEager: !d.image });
  const contentHtml = ads ? injectContentAds(responsive, ads) : responsive;
  return (
    <div lang={d.page.language ?? undefined} style={{ display: "contents" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: breadcrumbs.map((b, i) => ({ "@type": "ListItem", position: i + 1, name: b.label, item: base + (b.href ?? `/${d.page.slug}`) })) })} />
      <AdsenseScript ads={ads} />
      {opts.preview && <div className="mb-6 rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-sm text-amber-800">Mode pratinjau — status: {d.page.status}</div>}
      {theme.Page({
        site: ctx,
        page: { title: d.page.title, template: d.page.template, contentHtml, featuredImage: d.image ? { url: d.image.url, alt: d.image.alt, width: d.image.width, height: d.image.height } : null },
        breadcrumbs,
      })}
      {!opts.preview && <ViewTracker />}
    </div>
  );
}

type EntryData = NonNullable<Awaited<ReturnType<typeof getPublishedEntry>>>;

/** A custom content entry, rendered with the theme's page template (fields first, then content). */
export async function renderEntry(site: PublicSite, d: EntryData, opts: { preview?: boolean } = {}) {
  const ctx = await getSiteContext(site);
  const theme = getThemeModule(ctx.codeTheme);
  const base = ctx.baseUrl.replace(/\/$/, "");
  const breadcrumbs = [{ label: "Beranda", href: "/" }, d.type.hasArchive ? { label: d.type.name, href: `/${d.type.key}` } : { label: d.type.name }, { label: d.entry.title }];
  const { plugins } = await getSettings(site.id);
  const contentHtml = await responsiveImages(site.id, fieldsHtml(d.type.fields, d.entry.fields) + applyContentPlugins(await expandBlocks(site.id, d.entry.content), plugins, { kind: "entry", url: base + d.url, title: d.entry.title, siteUrl: base }), base, { firstEager: !d.image });
  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbs.map((b, i) => ({ "@type": "ListItem", position: i + 1, name: b.label, item: base + ("href" in b && b.href ? b.href : d.url) })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(schema)} />
      {opts.preview && <div className="mb-6 rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-sm text-amber-800">Mode pratinjau — status: {d.entry.status}</div>}
      {theme.Page({
        site: ctx,
        page: { title: d.entry.title, template: "default", contentHtml, featuredImage: d.image ? { url: d.image.url, alt: d.image.alt, width: d.image.width, height: d.image.height } : null },
        breadcrumbs,
      })}
      {!opts.preview && <ViewTracker />}
    </>
  );
}

/** Archive of a custom content type (/<key>), rendered with the theme's listing template. */
export async function renderEntryArchive(site: PublicSite, type: { id: string; key: string; name: string; description: string | null }, page: number) {
  const [ctx, list] = await Promise.all([getSiteContext(site), listPublishedEntries(site.id, type.id, type.key, page)]);
  return (
    <>
      {getThemeModule(ctx.codeTheme).Listing({
        site: ctx, total: list.total, kind: "archive", heading: type.name, description: type.description, posts: list.posts, page, totalPages: list.totalPages,
        basePath: `/${type.key}`, breadcrumbs: [{ label: "Beranda", href: "/" }, { label: type.name }],
      })}
      <ViewTracker />
    </>
  );
}
