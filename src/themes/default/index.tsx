/** "Aurora" – clean blog theme (list or grid homepage, optional sidebar). */
import type { ThemeModule } from "../types";
import { THEME_MANIFESTS } from "../manifests";
import { AuthorPage, Listing, NotFoundView, Shell, SinglePage, SinglePost } from "../shared/templates";
import { Pager, PostCardGrid, PostsList, WithSidebar } from "../shared/parts";
import { ListingAds } from "@/components/site/ad-slot";

const theme: ThemeModule = {
  manifest: THEME_MANIFESTS.find((m) => m.key === "default")!,
  Layout: ({ site, children }) => <Shell site={site}>{children}</Shell>,
  Home: (p) => {
    const layout = p.site.config.homepageLayout;
    const [lead, ...rest] = p.posts;
    return (
      <WithSidebar site={p.site}>
        {p.page === 1 && (
          <section className="mb-10 rounded-2xl bg-gradient-to-br from-[var(--primary)]/10 via-transparent to-[var(--accent)]/10 px-6 py-10 sm:px-10">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{p.site.name}</h1>
            {p.site.tagline && <p className="mt-2 max-w-xl text-lg text-[var(--t-muted)]">{p.site.tagline}</p>}
          </section>
        )}
        {layout === "magazine" && lead && p.page === 1 ? (
          <>
            <PostCardGrid post={lead} site={p.site} large />
            <div className="mt-10"><PostsList posts={rest} site={p.site} layout="grid" /></div>
          </>
        ) : (
          <PostsList posts={p.posts} site={p.site} layout={layout === "list" ? "list" : "grid"} />
        )}
        <ListingAds ads={p.site.ads} kind="home" />
        <Pager page={p.page} totalPages={p.totalPages} basePath={p.basePath} />
      </WithSidebar>
    );
  },
  Listing,
  Single: (p) => <SinglePost {...p} />,
  Page: SinglePage,
  Author: AuthorPage,
  NotFound: NotFoundView,
};
export default theme;
