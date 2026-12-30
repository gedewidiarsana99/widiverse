/** Builds public URLs according to the site's permalink structure. */
export type PermalinkStructure = "plain" | "blog" | "date";

export function postPath(post: { slug: string; publishedAt: Date | null }, structure: PermalinkStructure = "plain"): string {
  if (structure === "blog") return `/blog/${post.slug}`;
  if (structure === "date" && post.publishedAt) {
    const d = new Date(post.publishedAt);
    return `/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${post.slug}`;
  }
  return `/${post.slug}`;
}

/** Path segments reserved by the CMS; pages/posts cannot use these slugs. */
export const RESERVED_SLUGS = new Set([
  "admin", "api", "login", "logout", "category", "tag", "author", "search", "archive", "blog", "feed.xml",
  "sitemap.xml", "robots.txt", "uploads", "_next", "page", "newsletter", "preview",
]);
