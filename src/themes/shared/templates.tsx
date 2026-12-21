/** Default templates (header, footer, single, page, listing…) used by bundled themes. */
import { SitemapList } from "@/components/site/sitemap-list";
import { BackHome } from "@/components/site/back-home";
import { ContactSection } from "@/components/site/contact-section";
import Link from "next/link";
import { Search } from "lucide-react";
import type { AuthorProps, CategoriesIndexProps, ListingProps, SinglePageProps, SinglePostProps, SiteContext } from "../types";
import { Breadcrumbs, CategoryPills, formatDate, Img, Pager, PostsList, SocialLinks, Widget, WithSidebar } from "./parts";
import { DesktopNav, MobileNav, ThemeToggle } from "./client";
import { readingTime } from "@/lib/utils";
import { ListingAds } from "@/components/site/ad-slot";
import { SiteLogoImage } from "@/components/site/site-logo";

export function SiteHeader({ site, variant = "simple" }: { site: SiteContext; variant?: "simple" | "centered" }) {
  const c = site.config;
  const logo = site.logoUrl || site.logoDarkUrl ? (
    <SiteLogoImage site={site} />
  ) : (
    <span className="t-heading text-xl font-extrabold tracking-tight">{site.name}</span>
  );
  const actions = (
    <div className="flex items-center gap-1">
      {c.showSearchInHeader && <Link href="/search" className="hidden rounded-full p-2 text-[var(--t-muted)] hover:bg-[var(--t-soft)] md:block" aria-label="Cari"><Search className="size-4" /></Link>}
      <ThemeToggle />
      <MobileNav items={site.headerMenu} showSearch={c.showSearchInHeader} />
    </div>
  );
  const cls = `${c.stickyHeader ? "sticky top-0" : ""} z-30 border-b bg-[var(--background)]/85 backdrop-blur`;
  if (variant === "centered") {
    return (
      <header className={cls}>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex items-center justify-between py-5">
            <div className="w-24 text-xs text-[var(--t-muted)] max-md:hidden">{site.tagline.slice(0, 40)}</div>
            <Link href="/" className="mx-auto text-center md:mx-0">{logo}</Link>
            <div className="flex w-24 justify-end">{actions}</div>
          </div>
          <div className="hidden justify-center border-t py-1 md:flex"><DesktopNav items={site.headerMenu} /></div>
        </div>
      </header>
    );
  }
  return (
    <header className={cls}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="shrink-0">{logo}</Link>
        <div className="flex-1"><DesktopNav items={site.headerMenu} /></div>
        {actions}
      </div>
    </header>
  );
}

export function SiteFooter({ site }: { site: SiteContext }) {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-20 border-t bg-[var(--t-soft)]/50">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.3fr_repeat(auto-fit,minmax(180px,1fr))]">
          <div className="space-y-3">
            <p className="t-heading text-lg font-bold">{site.name}</p>
            <p className="max-w-xs text-sm text-[var(--t-muted)]">{site.tagline}</p>
            {site.social.length > 0 && <SocialLinks links={site.social} />}
          </div>
          {site.footerWidgets.filter((w) => w.type !== "social").map((w) => <Widget key={w.id} w={w} site={site} />)}
        </div>
        <div className="mt-10 flex flex-col gap-3 border-t pt-6 text-sm text-[var(--t-muted)] md:flex-row md:items-center md:justify-between">
          <p>{site.config.footerText || `© ${year} ${site.name}. Hak cipta dilindungi.`}{site.config.showPoweredBy && <> · Dibuat dengan Modern CMS</>}</p>
          <nav className="flex flex-wrap gap-4">{site.footerMenu.map((m) => <Link key={m.id} href={m.url} className="hover:text-[var(--foreground)]">{m.label}</Link>)}</nav>
        </div>
      </div>
    </footer>
  );
}

export function SinglePost({ site, post, related, breadcrumbs, comments, wide }: SinglePostProps & { wide?: boolean }) {
  return (
    <WithSidebar site={site} force={wide ? "none" : undefined}>
      <article>
        <Breadcrumbs items={breadcrumbs} />
        <header className="mb-8 space-y-4">
          <CategoryPills cats={post.categories} />
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]">{post.title}</h1>
          {post.excerpt && <p className="text-lg text-[var(--t-muted)]">{post.excerpt}</p>}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--t-muted)]">
            {post.author && (
              <span>
                {[post.author, ...(post.coAuthors ?? [])].map((a, i, all) => (
                  <span key={a.username}>
                    {i > 0 && (i === all.length - 1 ? " & " : ", ")}
                    <Link href={`/author/${a.username}`} className="font-medium text-[var(--foreground)] hover:text-[var(--primary)]">{a.name}</Link>
                  </span>
                ))}
              </span>
            )}
            {post.publishedAt && <time dateTime={new Date(post.publishedAt).toISOString()}>{formatDate(post.publishedAt, site)}</time>}
            <span>{readingTime(post.contentHtml)} menit baca</span>
          </div>
        </header>
        {post.featuredImage && <figure className="mb-8"><Img img={post.featuredImage} priority className="w-full rounded-2xl object-cover" sizes="(max-width: 1024px) 100vw, 800px" /></figure>}
        <div className="prose-cms" dangerouslySetInnerHTML={{ __html: post.contentHtml }} />
        {post.tags.length > 0 && (
          <div className="mt-10 flex flex-wrap gap-2 border-t pt-6">
            {post.tags.map((t) => <Link key={t.slug} href={`/tag/${t.slug}`} className="rounded-full bg-[var(--t-soft)] px-3 py-1 text-sm hover:bg-[var(--primary)] hover:text-white">#{t.name}</Link>)}
          </div>
        )}
      </article>
      {related.length > 0 && (
        <section className="mt-14 border-t pt-10">
          <h2 className="mb-6 text-xl font-bold">Artikel terkait</h2>
          <div className="grid gap-6 sm:grid-cols-3">
            {related.map((p) => (
              <Link key={p.id} href={p.url} className="group space-y-2">
                {p.featuredImage ? <Img img={p.featuredImage} sizes="300px" className="aspect-[3/2] w-full rounded-lg object-cover" /> : <div className="aspect-[3/2] rounded-lg bg-[var(--t-soft)]" />}
                <p className="font-semibold leading-snug group-hover:text-[var(--primary)]">{p.title}</p>
                <p className="text-xs text-[var(--t-muted)]">{formatDate(p.publishedAt, site)}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
      {comments}
      <BackHome />
    </WithSidebar>
  );
}

export function SinglePage({ site, page, breadcrumbs }: SinglePageProps) {
  const full = page.template === "full-width" || page.template === "landing";
  return (
    <WithSidebar site={site} force={full ? "none" : undefined}>
      <article className={page.template === "full-width" ? "mx-auto max-w-5xl" : ""}>
        {page.template !== "landing" && (
          <>
            <Breadcrumbs items={breadcrumbs} />
            <h1 className="mb-8 text-3xl font-extrabold tracking-tight sm:text-4xl">{page.title}</h1>
          </>
        )}
        {page.featuredImage && <Img img={page.featuredImage} priority className="mb-8 w-full rounded-2xl object-cover" />}
        <div className="prose-cms" dangerouslySetInnerHTML={{ __html: page.contentHtml }} />
        {page.template === "contact" && <ContactSection site={site} />}
        {page.template === "sitemap" && <SitemapList site={site} />}
        {page.template !== "landing" && <BackHome />}
      </article>
    </WithSidebar>
  );
}

export function Listing({ site, heading, description, posts, page, totalPages, basePath, breadcrumbs, query, kind }: ListingProps) {
  return (
    <WithSidebar site={site}>
      <Breadcrumbs items={breadcrumbs} />
      {heading && (
        <header className="mb-4 border-b pb-6">
          <h1 className="text-3xl font-extrabold tracking-tight">{heading}</h1>
          {description && <p className="mt-2 text-[var(--t-muted)]">{description}</p>}
        </header>
      )}
      {basePath === "/search" && (
        <form action="/search" role="search" className="my-6 flex gap-2">
          <input name="q" defaultValue={query} placeholder="Ketik kata kunci…" aria-label="Kata kunci" className="h-11 flex-1 rounded-lg border bg-transparent px-4 outline-none focus:ring-2 focus:ring-[var(--primary)]/30" autoFocus={!query} />
          <button className="rounded-lg bg-[var(--primary)] px-5 font-medium text-white">Cari</button>
        </form>
      )}
      <PostsList posts={posts} site={site} layout={site.config.homepageLayout === "list" ? "list" : "grid"} />
      <ListingAds ads={site.ads} kind={basePath === "/search" ? "search" : kind} />
      <Pager page={page} totalPages={totalPages} basePath={basePath} query={query} />
    </WithSidebar>
  );
}

export function AuthorPage(props: AuthorProps) {
  const { author } = props;
  return (
    <>
      <div className="mx-auto mb-10 flex max-w-3xl flex-col items-center gap-3 text-center">
        {author.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={author.avatarUrl} alt={author.name} className="size-20 rounded-full object-cover" />
        ) : (
          <div className="flex size-20 items-center justify-center rounded-full bg-[var(--primary)] text-2xl font-bold text-white">{author.name.slice(0, 1)}</div>
        )}
        <h1 className="text-2xl font-bold">{author.name}</h1>
        {author.bio && <p className="text-[var(--t-muted)]">{author.bio}</p>}
      </div>
      <Listing {...props} heading={undefined} />
    </>
  );
}

export function CategoriesIndex({ site, categories, breadcrumbs }: CategoriesIndexProps) {
  return (
    <WithSidebar site={site} force="none">
      <Breadcrumbs items={breadcrumbs} />
      <h1 className="mb-8 text-3xl font-extrabold tracking-tight">Kategori</h1>
      {categories.length === 0 && <p className="text-[var(--t-muted)]">Belum ada kategori.</p>}
      <div className="grid gap-6 sm:grid-cols-2">
        {categories.map((c) => (
          <section key={c.id} className="rounded-xl border p-5">
            <h2 className="text-lg font-bold"><Link href={`/category/${c.slug}`} className="hover:text-[var(--primary)]">{c.name}</Link> <span className="text-sm font-normal text-[var(--t-muted)]">({c.count})</span></h2>
            {c.description && <p className="mt-1 text-sm text-[var(--t-muted)]">{c.description}</p>}
            <ul className="mt-3 space-y-1.5 text-sm">{c.latest.map((p) => <li key={p.url}><Link href={p.url} className="hover:text-[var(--primary)]">{p.title}</Link></li>)}</ul>
          </section>
        ))}
      </div>
    </WithSidebar>
  );
}

export function NotFoundView({ site }: { site: SiteContext }) {
  return (
    <div className="mx-auto max-w-lg py-20 text-center">
      <p className="text-7xl font-black text-[var(--primary)]/20">404</p>
      <h1 className="mt-4 text-2xl font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-[var(--t-muted)]">Halaman yang Anda cari tidak ada di {site.name}.</p>
      <form action="/search" className="mt-6 flex gap-2"><input name="q" placeholder="Cari artikel…" className="h-11 flex-1 rounded-lg border bg-transparent px-4" /><button className="rounded-lg bg-[var(--primary)] px-5 text-white">Cari</button></form>
      <Link href="/" className="mt-6 inline-block text-[var(--primary)] hover:underline">← Kembali ke beranda</Link>
    </div>
  );
}

export function Shell({ site, children, headerVariant }: { site: SiteContext; children: React.ReactNode; headerVariant?: "simple" | "centered" }) {
  return (
    <div className="theme-root flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-[var(--background)] focus:px-3 focus:py-2">Lewati ke konten</a>
      <SiteHeader site={site} variant={headerVariant ?? site.config.headerStyle} />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">{children}</main>
      <SiteFooter site={site} />
    </div>
  );
}
