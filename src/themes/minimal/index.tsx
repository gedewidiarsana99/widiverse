/** "Paper" – minimalist, single-column essay theme. */
import Link from "next/link";
import type { ThemeModule } from "../types";
import { THEME_MANIFESTS } from "../manifests";
import { AuthorPage, Listing, NotFoundView, SiteFooter, SinglePage, SinglePost } from "../shared/templates";
import { formatDate, Pager } from "../shared/parts";
import { DesktopNav, MobileNav, ThemeToggle } from "../shared/client";
import { ListingAds } from "@/components/site/ad-slot";

const theme: ThemeModule = {
  manifest: THEME_MANIFESTS.find((m) => m.key === "minimal")!,
  Layout: ({ site, children }) => (
    <div className="theme-root flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-8">
        <Link href="/" className="t-heading text-lg font-bold">{site.name}</Link>
        <div className="flex items-center gap-1"><DesktopNav items={site.headerMenu} /><ThemeToggle /><MobileNav items={site.headerMenu} showSearch={site.config.showSearchInHeader} /></div>
      </header>
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-5 pb-10">{children}</main>
      <SiteFooter site={site} />
    </div>
  ),
  Home: (p) => (
    <div>
      {p.page === 1 && p.site.tagline && <p className="mb-12 text-xl leading-relaxed text-[var(--t-muted)]">{p.site.tagline}</p>}
      <ul className="space-y-10">
        {p.posts.map((post) => (
          <li key={post.id}>
            <time className="text-sm text-[var(--t-muted)]">{formatDate(post.publishedAt, p.site)}</time>
            <h2 className="t-heading mt-1 text-2xl font-bold leading-snug"><Link href={post.url} className="hover:text-[var(--primary)]">{post.title}</Link></h2>
            {post.excerpt && <p className="mt-2 text-[var(--t-muted)]">{post.excerpt}</p>}
          </li>
        ))}
      </ul>
      <ListingAds ads={p.site.ads} kind="home" />
      <Pager page={p.page} totalPages={p.totalPages} basePath={p.basePath} />
    </div>
  ),
  Listing: (p) => <Listing {...p} site={{ ...p.site, config: { ...p.site.config, sidebar: "none", homepageLayout: "list" } }} />,
  Single: (p) => <SinglePost {...p} wide />,
  Page: (p) => <SinglePage {...p} site={{ ...p.site, config: { ...p.site.config, sidebar: "none" } }} />,
  Author: AuthorPage,
  NotFound: NotFoundView,
};
export default theme;
