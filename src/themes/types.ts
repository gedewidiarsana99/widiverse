/**
 * Theme contract. A theme is a folder in `src/themes/<key>/` that exports a
 * `ThemeModule`. The CMS core only talks to themes through this interface, so
 * new themes can be added without touching core code.
 */
import type { ReactNode } from "react";
import { z } from "zod";
import type { AdsRuntime } from "@/lib/ads";

export const themeConfigSchema = z.object({
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#4f46e5"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0ea5e9"),
  bodyFont: z.enum(["inter", "system", "serif", "mono"]).default("inter"),
  headingFont: z.enum(["inter", "system", "serif", "mono"]).default("inter"),
  baseFontSize: z.coerce.number().int().min(14).max(20).default(16),
  headerStyle: z.enum(["simple", "centered"]).default("simple"),
  stickyHeader: z.boolean().default(true),
  showSearchInHeader: z.boolean().default(true),
  homepageLayout: z.enum(["list", "grid", "magazine"]).default("list"),
  sidebar: z.enum(["right", "left", "none"]).default("right"),
  footerText: z.string().max(500).default(""),
  showPoweredBy: z.boolean().default(true),
  customCss: z.string().max(50000).default(""),
  /** Initial colour mode for first-time visitors (they can still toggle). */
  colorMode: z.enum(["system", "dark", "light"]).default("system"),
  /** Colour palette (themes that support it, e.g. Tekno). */
  palette: z.enum(["grafit", "nord", "mocha", "navy"]).default("grafit"),
  /** Homepage hero (themes that have one). Wrap a word in *asterisks* to highlight it. */
  heroBadge: z.string().max(60).default(""),
  heroTitle: z.string().max(160).default(""),
  heroDescription: z.string().max(400).default(""),
});
export type ThemeConfig = z.infer<typeof themeConfigSchema>;

export type ThemeManifest = {
  key: string;
  name: string;
  version: string;
  description: string;
  author: string;
  /** Defaults merged under the site's saved theme settings. */
  defaults: Partial<ThemeConfig>;
};

/* ---------- data passed to theme templates ---------- */

export type MenuLink = { id: string; label: string; url: string; openInNewTab: boolean; children: MenuLink[] };

export type PostCardData = {
  id: string;
  title: string;
  slug: string;
  url: string;
  excerpt: string | null;
  publishedAt: Date | null;
  viewCount: number;
  author: { name: string; username: string } | null;
  featuredImage: { url: string; alt: string | null; width: number | null; height: number | null } | null;
  categories: { name: string; slug: string }[];
  readingMinutes: number;
};

export type CategoryInfo = { id: string; name: string; slug: string; description: string | null; parentId: string | null; count: number };

/** Site-wide lists that richer themes use for footers, chips and menus. */
export type SiteDirectory = {
  totalPosts: number;
  categories: CategoryInfo[];
  popularTags: { name: string; slug: string; count: number }[];
  recentPosts: PostCardData[];
  owner: { name: string; username: string; avatarUrl: string | null; bio: string | null } | null;
};

export type WidgetData =
  | { id: string; type: "search"; title: string | null }
  | { id: string; type: "recent_posts" | "popular_posts"; title: string | null; posts: PostCardData[] }
  | { id: string; type: "categories"; title: string | null; categories: { name: string; slug: string; count: number }[] }
  | { id: string; type: "tags"; title: string | null; tags: { name: string; slug: string }[] }
  | { id: string; type: "social"; title: string | null; links: { network: string; url: string }[] }
  | { id: string; type: "html"; title: string | null; html: string };

export type SiteContext = {
  siteId: string;
  name: string;
  tagline: string;
  logoUrl: string;
  /** Dark-mode variant of the logo; empty = logoUrl is used in both modes. */
  logoDarkUrl: string;
  contactEmail: string;
  baseUrl: string;
  language: string;
  dateFormat: string;
  config: ThemeConfig;
  headerMenu: MenuLink[];
  footerMenu: MenuLink[];
  sidebarWidgets: WidgetData[];
  footerWidgets: WidgetData[];
  social: { network: string; url: string }[];
  directory: SiteDirectory;
  /** AdSense config for this request; null/absent = no ads. */
  ads?: AdsRuntime | null;
};

export type Crumb = { label: string; href?: string };

export type ListingProps = {
  site: SiteContext;
  heading?: string;
  description?: string | null;
  posts: PostCardData[];
  page: number;
  totalPages: number;
  basePath: string;
  breadcrumbs: Crumb[];
  featured?: PostCardData[];
  query?: string;
  /** Total matching posts (all pages). */
  total?: number;
  kind?: "home" | "category" | "tag" | "search" | "archive" | "author";
};

export type AdjacentPost = { title: string; url: string } | null;

export type SinglePostProps = {
  site: SiteContext;
  post: Omit<PostCardData, "author"> & {
    contentHtml: string;
    tags: { name: string; slug: string }[];
    updatedAt: Date;
    author: { name: string; username: string; bio?: string | null; avatarUrl?: string | null } | null;
    /** Co-authors shown next to the author in the byline. */
    coAuthors?: { name: string; username: string }[];
  };
  adjacent?: { prev: AdjacentPost; next: AdjacentPost };
  related: PostCardData[];
  breadcrumbs: Crumb[];
  comments: ReactNode;
};

export type SinglePageProps = {
  site: SiteContext;
  page: { title: string; contentHtml: string; template: string; featuredImage: PostCardData["featuredImage"] };
  breadcrumbs: Crumb[];
};

export type AuthorProps = ListingProps & {
  author: { name: string; username: string; bio: string | null; avatarUrl: string | null };
};

export type CategoriesIndexProps = {
  site: SiteContext;
  categories: (CategoryInfo & { latest: { title: string; url: string; publishedAt: Date | null }[] })[];
  breadcrumbs: Crumb[];
};

export type ThemeModule = {
  manifest: ThemeManifest;
  Layout: (props: { site: SiteContext; children: ReactNode }) => ReactNode;
  Home: (props: ListingProps) => ReactNode;
  Listing: (props: ListingProps) => ReactNode;
  Single: (props: SinglePostProps) => ReactNode;
  Page: (props: SinglePageProps) => ReactNode;
  Author: (props: AuthorProps) => ReactNode;
  NotFound: (props: { site: SiteContext }) => ReactNode;
  /** Optional `/category` index page; a shared default is used when absent. */
  Categories?: (props: CategoriesIndexProps) => ReactNode;
};
