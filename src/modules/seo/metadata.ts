/** Builds Next.js Metadata (title, description, canonical, OG, Twitter, robots) from DB content + settings. */
import "server-only";
import type { Metadata } from "next";
import { redirect, permanentRedirect, notFound } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { redirects, type SeoMeta } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import type { PublicSite } from "@/lib/tenant";
import type { SiteContext } from "@/themes/types";

type Input = {
  site: PublicSite;
  title?: string;
  description?: string | null;
  path: string;
  image?: string | null;
  type?: "website" | "article";
  seo?: SeoMeta;
  publishedTime?: Date | null;
  modifiedTime?: Date | null;
  authors?: string[];
  tags?: string[];
  noindex?: boolean;
  /** Content language and its translations (code → path or URL), for hreflang. */
  language?: string | null;
  translations?: Record<string, string>;
};

export async function buildMetadata(i: Input): Promise<Metadata> {
  const s = await getSettings(i.site.id);
  const base = (s.general.siteUrl || i.site.baseUrl).replace(/\/$/, "");
  const rawTitle = i.seo?.title || i.title;
  const title = rawTitle ? s.seo.titleTemplate.replace("%s", rawTitle).replace("{site}", s.general.siteName) : `${s.general.siteName}${s.general.tagline ? ` — ${s.general.tagline}` : ""}`;
  const description = (i.seo?.description || i.description || s.seo.defaultMetaDescription || s.general.tagline || "").slice(0, 300);
  const canonical = i.seo?.canonical || `${base}${i.path}`;
  const imgRaw = i.seo?.ogImage || i.image || s.seo.defaultOgImage;
  const image = imgRaw ? (imgRaw.startsWith("http") ? imgRaw : `${base}${imgRaw}`) : undefined;
  const noindex = i.noindex || i.seo?.noindex || s.reading.discourageSearchEngines;
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical,
      types: { "application/rss+xml": `${base}/feed.xml` },
      ...(i.translations && Object.keys(i.translations).length
        ? { languages: Object.fromEntries(Object.entries({ [i.language || s.general.language]: i.path, ...i.translations }).map(([k, v]) => [k, v.startsWith("http") ? v : base + v])) }
        : {}),
    },
    robots: {
      index: !noindex,
      follow: !(i.seo?.nofollow || s.reading.discourageSearchEngines),
      // Large image and full-length text previews in search results and Google Discover.
      ...(noindex ? {} : { "max-image-preview": "large" as const, "max-snippet": -1, "max-video-preview": -1 }),
    },
    openGraph: {
      type: i.type ?? "website",
      title: rawTitle || title,
      description,
      url: canonical,
      siteName: s.general.siteName,
      locale: ogLocale(i.language || s.general.language),
      images: image ? [{ url: image }] : undefined,
      ...(i.type === "article" ? { publishedTime: i.publishedTime?.toISOString(), modifiedTime: i.modifiedTime?.toISOString(), authors: i.authors, tags: i.tags } : {}),
    },
    twitter: { card: image ? "summary_large_image" : "summary", title: rawTitle || title, description, images: image ? [image] : undefined, site: s.seo.twitterHandle || undefined },
  };
}

function ogLocale(lang: string) {
  const map: Record<string, string> = { id: "id_ID", en: "en_US", ms: "ms_MY", jv: "jv_ID", ja: "ja_JP", ko: "ko_KR", zh: "zh_CN", ar: "ar_AR", fr: "fr_FR", de: "de_DE", es: "es_ES", nl: "nl_NL", pt: "pt_PT" };
  return map[lang] ?? lang.replace("-", "_");
}

/** Before showing a 404, honour a matching redirect from the Redirect Manager. */
export async function redirectOrNotFound(siteId: string, path: string): Promise<never> {
  const clean = decodeURIComponent(path).replace(/\/+$/, "") || "/";
  const [r] = await db.select().from(redirects).where(and(eq(redirects.siteId, siteId), sql`${redirects.source} in (${clean}, ${clean + "/"})`)).limit(1);
  if (r) {
    await db.update(redirects).set({ hits: sql`${redirects.hits} + 1` }).where(eq(redirects.id, r.id));
    // Next.js issues 308 for permanent and 307 for temporary redirects (SEO-equivalent to 301/302).
    if (r.statusCode === 301 || r.statusCode === 308) permanentRedirect(r.destination);
    redirect(r.destination);
  }
  notFound();
}

/** Structured data for the home page: the site itself and who publishes it. */
export function siteSchema(ctx: Pick<SiteContext, "name" | "tagline" | "logoUrl" | "social" | "baseUrl" | "language">) {
  const base = ctx.baseUrl.replace(/\/$/, "");
  return [
    {
      "@context": "https://schema.org", "@type": "WebSite", "@id": `${base}/#website`, name: ctx.name, url: `${base}/`, description: ctx.tagline || undefined, inLanguage: ctx.language, publisher: { "@id": `${base}/#organization` },
      potentialAction: { "@type": "SearchAction", target: `${base}/search?q={search_term_string}`, "query-input": "required name=search_term_string" },
    },
    {
      "@context": "https://schema.org", "@type": "Organization", "@id": `${base}/#organization`, name: ctx.name, url: `${base}/`,
      logo: ctx.logoUrl ? (ctx.logoUrl.startsWith("http") ? ctx.logoUrl : base + ctx.logoUrl) : undefined,
      sameAs: ctx.social.length ? ctx.social.map((s) => s.url) : undefined,
    },
  ];
}

export function jsonLd(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
