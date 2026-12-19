/** "Headline" – news/magazine theme with a featured story and card grid. */
import Link from "next/link";
import type { ThemeModule } from "../types";
import { THEME_MANIFESTS } from "../manifests";
import { AuthorPage, Listing, NotFoundView, Shell, SinglePage, SinglePost } from "../shared/templates";
import { formatDate, Img, Pager, PostCardGrid, Sidebar } from "../shared/parts";
import { ListingAds } from "@/components/site/ad-slot";

const theme: ThemeModule = {
  manifest: THEME_MANIFESTS.find((m) => m.key === "magazine")!,
  Layout: ({ site, children }) => (
    <>
      <div className="theme-root bg-[var(--primary)] py-1.5 text-center text-xs font-medium text-white">{site.tagline}</div>
      <Shell site={site} headerVariant="centered">{children}</Shell>
    </>
  ),
  Home: (p) => {
    const featured = p.featured?.length ? p.featured : p.posts.slice(0, 1);
    const lead = featured[0];
    const rest = p.posts.filter((x) => x.id !== lead?.id);
    const side = rest.slice(0, 4);
    const grid = rest.slice(4);
    return (
      <div className="space-y-12">
        {p.page === 1 && lead && (
          <section className="grid gap-8 lg:grid-cols-[2fr_1fr]">
            <PostCardGrid post={lead} site={p.site} large />
            <div className="divide-y border-t lg:border-t-0">
              {side.map((s) => (
                <Link key={s.id} href={s.url} className="group flex gap-4 py-4 first:pt-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">{s.categories[0]?.name}</p>
                    <p className="t-heading font-bold leading-snug group-hover:text-[var(--primary)]">{s.title}</p>
                    <p className="mt-1 text-xs text-[var(--t-muted)]">{formatDate(s.publishedAt, p.site)}</p>
                  </div>
                  {s.featuredImage && <Img img={s.featuredImage} sizes="96px" className="size-20 shrink-0 rounded-lg object-cover" />}
                </Link>
              ))}
            </div>
          </section>
        )}
        <div className="grid gap-12 lg:grid-cols-[1fr_300px]">
          <section>
            <h2 className="t-heading mb-6 border-b-2 border-[var(--foreground)] pb-2 text-sm font-black uppercase tracking-widest">Terbaru</h2>
            <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2">{(p.page === 1 ? grid : p.posts).map((x) => <PostCardGrid key={x.id} post={x} site={p.site} />)}</div>
            {p.page === 1 && grid.length === 0 && <p className="text-sm text-[var(--t-muted)]">Tambahkan lebih banyak artikel untuk mengisi grid.</p>}
            <ListingAds ads={p.site.ads} kind="home" />
            <Pager page={p.page} totalPages={p.totalPages} basePath={p.basePath} />
          </section>
          {p.site.config.sidebar !== "none" && <Sidebar site={p.site} />}
        </div>
      </div>
    );
  },
  Listing,
  Single: (p) => <SinglePost {...p} />,
  Page: SinglePage,
  Author: AuthorPage,
  NotFound: NotFoundView,
};
export default theme;
