/**
 * "Tekno" – dark tech blog theme with selectable palettes (palettes.ts): serif headings,
 * 3-column card grid, search palette (⌘K), sticky table of contents,
 * category index and a rich footer.
 */
import { SitemapList } from "@/components/site/sitemap-list";
import { BackHome } from "@/components/site/back-home";
import { ContactSection } from "@/components/site/contact-section";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import type { ListingProps, SiteContext, ThemeModule } from "../types";
import { THEME_MANIFESTS } from "../manifests";
import { Img } from "../shared/parts";
import { ThemeToggle } from "../shared/client";
import { slugify } from "@/lib/utils";
import { SearchPalette, SearchTrigger, TkMobileNav, TkNav, Toc } from "./client";
import { CardGrid, CategoryChip, Container, Crumbs, Footer, Highlight, Label, LeadPosts, Logo, MetaPath, PageHeader, Pagination, PostCard, longDate, shortDate } from "./parts";
import { catVisual } from "./visual";
import { paletteCss } from "./palettes";
import { ListingAds } from "@/components/site/ad-slot";

/* ---------------- styles ---------------- */

const CSS = `
.tk,.tk-vars{--tk-accent-soft:color-mix(in srgb,var(--tk-link) 11%,transparent);--tk-foot:color-mix(in srgb,var(--tk-card) 60%,var(--tk-bg));--tk-ease:cubic-bezier(.22,1,.36,1)}
.tk-vars.back-to-top{background:var(--tk-card);color:var(--tk-head);border:1px solid var(--tk-line);border-radius:10px;width:2.75rem;height:2.75rem;box-shadow:0 8px 24px rgba(0,0,0,.18)}
.tk-vars.back-to-top:hover{background:var(--tk-chip)}
.tk{background:var(--tk-bg);color:var(--tk-text)}
.tk ::selection{background:color-mix(in srgb,var(--tk-link) 35%,transparent)}
.tk-header{background:color-mix(in srgb,var(--tk-bg) 92%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--tk-line)}
.tk-meta{font-family:ui-monospace,"Cascadia Mono","SF Mono",Menlo,Consolas,monospace;font-size:12px;line-height:18px;font-variant-numeric:tabular-nums;color:var(--tk-mute)}
.tk .tk-label{font-family:inherit}
.tk-square{display:inline-flex;align-items:center;justify-content:center;width:2.25rem;height:2.25rem;border-radius:8px;border:1px solid var(--tk-line);color:var(--tk-mute);transition:color .15s var(--tk-ease),background-color .15s var(--tk-ease)}
.tk-square:hover{color:var(--tk-head);background:var(--tk-chip)}
.tk-btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;height:2.75rem;padding:0 1.125rem;border-radius:10px;font-size:.875rem;font-weight:500;white-space:nowrap;cursor:pointer;background:var(--tk-cta);color:#fff;transition:background-color .15s var(--tk-ease),transform .15s var(--tk-ease)}
.tk-btn:hover{background:color-mix(in srgb,var(--tk-cta) 88%,#000)}
.tk-btn:active{transform:scale(.98)}
.tk-btn-quiet{background:transparent;color:var(--tk-head);border:1px solid var(--tk-line)}
.tk-btn-quiet:hover{background:var(--tk-chip)}
.tk :is(a,button,summary):focus-visible,.tk-vars :is(a,button):focus-visible,.tk-vars.back-to-top:focus-visible{outline:2px solid var(--tk-link);outline-offset:3px;border-radius:6px}
.tk-toc{scrollbar-width:thin;scrollbar-color:transparent transparent}
.tk-toc:is(:hover,:focus-within){scrollbar-color:var(--tk-line) transparent}
.tk .prose-cms{color:var(--tk-text);font-size:1.0625rem;line-height:1.8}
.tk .prose-cms h2,.tk .prose-cms h3,.tk .prose-cms h4{color:var(--tk-head);font-weight:600;scroll-margin-top:5.5rem}
.tk .prose-cms h2{font-size:1.65em;margin-top:2em}
.tk .prose-cms strong{color:var(--tk-head)}
.tk .prose-cms a{color:var(--tk-link)}
.tk .prose-cms blockquote{font-style:normal;color:var(--tk-text);border:0;border-left:2px solid var(--tk-link);background:none;border-radius:0;padding:.25em 0 .25em 1.25em}
.tk .prose-cms table{border-collapse:separate;border-spacing:0;border:1px solid var(--tk-line);border-radius:12px;overflow:hidden;font-size:.92em}
.tk .prose-cms th,.tk .prose-cms td{border:0;border-bottom:1px solid var(--tk-line);padding:.7em .9em}
.tk .prose-cms tr:last-child td{border-bottom:0}
.tk .prose-cms th{background:var(--tk-chip);color:var(--tk-head)}
.tk .prose-cms code{background:var(--tk-chip);color:var(--tk-head)}
.tk .prose-cms pre{background:var(--tk-pre);border:1px solid var(--tk-line)}
.tk .prose-cms img{border-radius:12px}
.tk .prose-cms hr{border-top-color:var(--tk-line)}
.tk .prose-cms :is(h2,h3,h4) strong{font-weight:inherit}
.tk .cms-share__btn{border-color:var(--tk-line);border-radius:8px;font-weight:500}
.tk .cms-share__label,.tk .cms-readalso__label,.tk .cms-series summary,.tk .cms-toc summary{font-weight:600;color:var(--tk-head)}
.tk .cms-readalso,.tk .cms-series,.tk .cms-toc,.tk .cms-fields{border-color:var(--tk-line);border-radius:12px}
.tk .cms-readalso{border-left:1px solid var(--tk-line)}
.tk .cms-newsletter{background:var(--tk-card);border-color:var(--tk-line);border-radius:12px;padding:1.5rem}
.tk .cms-newsletter__icon{display:none}
.tk .cms-newsletter__title,.tk .contact-card__title,.tk .contact-form__title{font-weight:500;color:var(--tk-head)}
.tk .cms-newsletter__text{color:var(--tk-mute);opacity:1}
.tk .cms-newsletter__form input[type="email"]{background:var(--tk-bg);border-color:var(--tk-line);border-radius:10px}
.tk .cms-newsletter__form button,.tk .cms-newsletter__button{background:var(--tk-cta);border-radius:10px;font-size:.875rem;font-weight:500}
.tk .contact-card,.tk .contact-form{background:var(--tk-card);border-color:var(--tk-line);border-radius:12px}
.tk .contact-card__icon{background:var(--tk-chip);color:var(--tk-mute);border-radius:10px}
.tk :is(.contact-card__button,.contact-form__submit){border-radius:10px;font-weight:500}
.tk .contact-card__button:hover{transform:none}
.tk .contact-card__link{border-radius:8px}
.tk .contact-card__label{font-size:13px;font-weight:500;letter-spacing:0;text-transform:none}
.tk .back-home{border-color:var(--tk-line);border-radius:10px;font-weight:500}
.tk .back-home:hover{background:var(--tk-chip);color:var(--tk-head)}
.tk .back-home:hover svg{transform:none}
.tk .tk-comments{--primary:var(--tk-link)}
.tk .tk-comments form button:not([type="button"]){background:var(--tk-cta);height:2.75rem;border-radius:10px}
.tk .tk-comments h2{font-size:1.5rem;line-height:2rem;font-weight:500;color:var(--tk-head)}
.tk .tk-comments h3{font-weight:500;color:var(--tk-head)}
.tk .tk-comments :is(input,textarea){border-radius:10px}
@media (prefers-reduced-motion:reduce){.tk *,.tk-vars *{transition-duration:.01ms!important}}
`;

/* ---------------- helpers ---------------- */

/** Adds ids to h2/h3 headings and returns a table of contents. */
function withHeadingIds(html: string) {
  const toc: { id: string; text: string; level: number }[] = [];
  const used = new Set<string>();
  const out = html.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi, (_m, lvl: string, attrs: string, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
    if (!text) return _m;
    const existing = attrs.match(/\sid=["']([^"']+)["']/)?.[1];
    let id = existing ?? (slugify(text) || "bagian");
    if (!existing) { let n = 2; const base = id; while (used.has(id)) id = `${base}-${n++}`; }
    used.add(id);
    toc.push({ id, text, level: Number(lvl) });
    return existing ? _m : `<h${lvl}${attrs} id="${id}">${inner}</h${lvl}>`;
  });
  return { html: out, toc };
}

const navCats = (site: SiteContext) => site.directory.categories.map(({ name, slug, count }) => ({ name, slug, count }));

/* ---------------- listing ---------------- */

function ListingView(p: ListingProps & { badge?: string; title?: string; description?: string | null }) {
  const kind = p.kind ?? "category";
  const total = p.total ?? p.posts.length;
  return (
    <>
      <PageHeader
        site={p.site}
        crumbs={kind === "home" ? undefined : p.breadcrumbs}
        badge={p.badge}
        title={p.title ?? p.heading ?? "Artikel"}
        description={p.description ?? p.description}
        chipsLabel="Jelajahi kategori"
        stats={<><span className="text-[var(--tk-head)]">{total}</span> artikel{p.totalPages > 1 && `, halaman ${p.page} dari ${p.totalPages}`}</>}
      >
        {kind === "search" && (
          <form action="/search" role="search" className="mt-5 flex max-w-lg gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-[10px] border border-[var(--tk-line)] bg-[var(--tk-card)] px-3 focus-within:border-[var(--tk-link)]">
              <Search className="size-4 text-[var(--tk-mute)]" />
              <input name="q" defaultValue={p.query} placeholder="Kata kunci" aria-label="Kata kunci" className="h-11 flex-1 bg-transparent outline-none" autoFocus={!p.query} />
            </div>
            <button className="tk-btn">Cari</button>
          </form>
        )}
      </PageHeader>
      <Container className="pt-10">
        <CardGrid posts={p.posts} site={p.site} />
        <ListingAds ads={p.site.ads} kind={kind} />
        <Pagination page={p.page} totalPages={p.totalPages} basePath={p.basePath} query={p.query} />
      </Container>
    </>
  );
}

/* ---------------- theme ---------------- */

const theme: ThemeModule = {
  manifest: THEME_MANIFESTS.find((m) => m.key === "tekno")!,

  Layout: ({ site, children }) => {
    const cats = navCats(site);
    return (
      <div className="theme-root tk flex min-h-screen flex-col">
        <style dangerouslySetInnerHTML={{ __html: paletteCss(site.config.palette) + CSS }} />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-lg focus:bg-[var(--tk-card)] focus:px-3 focus:py-2">Lewati ke konten</a>
        <header className={`tk-header z-40 ${site.config.stickyHeader ? "sticky top-0" : ""}`}>
          <Container className="flex h-16 items-center gap-3">
            <Link href="/" className="mr-auto shrink-0" aria-label={`${site.name} — Beranda`}><Logo site={site} /></Link>
            {site.config.showSearchInHeader && <SearchPalette categories={cats} />}
            <ThemeToggle />
            <TkNav items={site.headerMenu} categories={cats} />
            <TkMobileNav items={site.headerMenu} categories={cats} />
          </Container>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <Footer site={site} />
      </div>
    );
  },

  Home: (p) => {
    const { site } = p;
    const c = site.config;
    if (p.page > 1) return <ListingView {...p} kind="home" title="Artikel terbaru" description={c.heroDescription || site.tagline} />;
    const title = c.heroTitle || site.tagline || site.name;
    const desc = c.heroDescription || (c.heroTitle ? site.tagline : "");
    const { categories, popularTags, totalPosts } = site.directory;
    const shown = categories.filter((x) => x.count > 0);
    // The label is only worth showing when it says something the logo doesn't.
    const label = c.heroBadge && c.heroBadge.toLowerCase() !== site.name.toLowerCase() ? c.heroBadge : "";
    // The large spot needs a picture: the newest of the first three that has one. Without any, all posts go in the grid.
    const first = p.posts.slice(0, p.posts.length >= 3 ? 3 : 1);
    const lead = first.find((x) => x.featuredImage);
    const top = lead ? [lead, ...first.filter((x) => x !== lead)] : [];
    const rest = p.posts.slice(top.length);
    return (
      <>
        <Container className="pb-10 pt-12 sm:pb-12 sm:pt-16">
          <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-8">
            <div>
              {label && <Label className="mb-3">{label}</Label>}
              <h1 className="max-w-2xl text-balance font-[family-name:var(--heading-font)] text-4xl font-medium leading-[1.08] tracking-[-0.02em] text-[var(--tk-head)] sm:text-5xl lg:text-[3.5rem]">
                <Highlight text={title} />
              </h1>
            </div>
            <div className="lg:pb-1.5">
              {desc && <p className="max-w-xl leading-relaxed text-[var(--tk-mute)]">{desc}</p>}
              <p className={`text-sm tabular-nums text-[var(--tk-mute)] ${desc ? "mt-4" : ""}`}>
                <a href="#artikel" className="text-[var(--tk-link)] underline-offset-4 hover:underline">Jelajahi {totalPosts} artikel</a> dalam <Link href="/category" className="text-[var(--tk-head)] underline-offset-4 hover:underline">{categories.length} kategori</Link>
              </p>
            </div>
          </div>
        </Container>

        <Container>
          <LeadPosts posts={top} site={site} />
          <div id="artikel" className={`scroll-mt-20 border-t border-[var(--tk-line)] pt-10 ${top.length ? "mt-14" : ""}`}>
            {(rest.length > 0 || !top.length) && (
              <>
                <h2 className="mb-6 font-[family-name:var(--heading-font)] text-2xl font-medium text-[var(--tk-head)]">{top.length ? "Artikel lainnya" : "Artikel terbaru"}</h2>
                <CardGrid posts={rest} site={site} eager={false} />
              </>
            )}
            <ListingAds ads={site.ads} kind="home" />
            <Pagination page={p.page} totalPages={p.totalPages} basePath={p.basePath} />
          </div>

          {(shown.length > 0 || popularTags.length > 0) && (
            <section className="mt-16 border-t border-[var(--tk-line)] pt-10">
              <div className="mb-6 flex items-center justify-between gap-4">
                <h2 className="font-[family-name:var(--heading-font)] text-2xl font-medium text-[var(--tk-head)]">Telusuri topik</h2>
                <Link href="/category" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--tk-link)] underline-offset-4 hover:underline">Lihat semua <ArrowRight className="size-4" strokeWidth={1.5} /></Link>
              </div>
              {shown.length > 0 && (
                <>
                  <Label className="mb-3">Kategori</Label>
                  <div className="flex flex-wrap gap-2">{shown.map((cat, i) => <CategoryChip key={cat.slug} cat={cat} index={i} />)}</div>
                </>
              )}
              {popularTags.length > 0 && (
                <>
                  <Label className="mb-3 mt-8">Topik populer</Label>
                  <div className="flex flex-wrap gap-2">
                    {popularTags.map((t) => <Link key={t.slug} href={`/tag/${t.slug}`} className="inline-flex h-8 items-center rounded-lg bg-[var(--tk-chip)] px-3 text-[13px] text-[var(--tk-text)] transition-colors hover:text-[var(--tk-head)]">#{t.name}</Link>)}
                  </div>
                </>
              )}
            </section>
          )}
        </Container>
      </>
    );
  },

  Listing: (p) => <ListingView {...p} />,

  Author: (p) => (
    <ListingView
      {...p}
      kind="author"
      title={p.author.name}
      description={p.author.bio || `Semua artikel yang ditulis oleh ${p.author.name}.`}
    />
  ),

  Single: ({ site, post, related, breadcrumbs, comments, adjacent }) => {
    const { html, toc } = withHeadingIds(post.contentHtml);
    const hasToc = toc.length >= 2;
    return (
      <Container className="pb-4 pt-8">
        <div className={hasToc ? "grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] xl:gap-14" : ""}>
          {hasToc && <aside className="hidden lg:block"><Toc items={toc} /></aside>}
          <div className={`min-w-0 ${hasToc ? "max-w-3xl" : "mx-auto max-w-3xl"}`}>
            <article>
              <Crumbs items={breadcrumbs} trail />
              <h1 className="text-balance font-[family-name:var(--heading-font)] text-3xl font-medium leading-tight tracking-tight text-[var(--tk-head)] sm:text-[2.5rem]">{post.title}</h1>
              <MetaPath
                className="mt-5"
                items={[
                  post.author && [post.author, ...(post.coAuthors ?? [])].map((a, n, all) => (
                    <span key={a.username}>
                      {n > 0 && (n === all.length - 1 ? " & " : ", ")}
                      <Link href={`/author/${a.username}`} className="text-[var(--tk-head)] hover:text-[var(--tk-link)]">{a.name}</Link>
                    </span>
                  )),
                  post.publishedAt && <time dateTime={new Date(post.publishedAt).toISOString()}>{longDate(post.publishedAt, site)}</time>,
                  `${post.readingMinutes} menit baca`,
                ]}
              />
              {post.featuredImage && (
                <figure className="mt-8 overflow-hidden rounded-xl bg-[var(--tk-chip)]">
                  <Img img={post.featuredImage} priority className="w-full object-cover" sizes="(max-width: 1024px) 100vw, 768px" />
                </figure>
              )}
              <div className="prose-cms mt-8" dangerouslySetInnerHTML={{ __html: html }} />

              {post.author && (
                <aside className="mt-12 border-t border-[var(--tk-line)] pt-8">
                  <Label>Ditulis oleh</Label>
                  <div className="mt-3 flex items-start gap-4">
                    {post.author.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={post.author.avatarUrl} alt="" className="size-12 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--tk-chip)] text-lg font-medium text-[var(--tk-head)]">{post.author.name.slice(0, 1)}</span>
                    )}
                    <div>
                      <p className="font-[family-name:var(--heading-font)] text-lg font-medium text-[var(--tk-head)]">{post.author.name}</p>
                      {post.author.bio && <p className="mt-1 text-sm leading-relaxed text-[var(--tk-mute)]">{post.author.bio}</p>}
                      <Link href={`/author/${post.author.username}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--tk-link)] underline-offset-4 hover:underline">Profil penulis <ArrowRight className="size-3.5" /></Link>
                    </div>
                  </div>
                </aside>
              )}

              {(adjacent?.prev || adjacent?.next) && (
                <nav className="mt-8 grid gap-4 border-t border-[var(--tk-line)] pt-6 sm:grid-cols-2" aria-label="Artikel lainnya">
                  {adjacent.prev ? (
                    <Link href={adjacent.prev.url} rel="prev" className="group rounded-xl border border-[var(--tk-line)] p-4 transition-colors hover:bg-[var(--tk-card)]">
                      <span className="flex items-center gap-1.5 text-[13px] text-[var(--tk-mute)]"><ArrowLeft className="size-3" /> Sebelumnya</span>
                      <span className="mt-1.5 line-clamp-2 block font-medium text-[var(--tk-head)] group-hover:text-[var(--tk-link)]">{adjacent.prev.title}</span>
                    </Link>
                  ) : <span />}
                  {adjacent.next && (
                    <Link href={adjacent.next.url} rel="next" className="group rounded-xl border border-[var(--tk-line)] p-4 text-right transition-colors hover:bg-[var(--tk-card)]">
                      <span className="flex items-center justify-end gap-1.5 text-[13px] text-[var(--tk-mute)]">Selanjutnya <ArrowRight className="size-3" /></span>
                      <span className="mt-1.5 line-clamp-2 block font-medium text-[var(--tk-head)] group-hover:text-[var(--tk-link)]">{adjacent.next.title}</span>
                    </Link>
                  )}
                </nav>
              )}

              {related.length > 0 && (
                <section className="mt-12 border-t border-[var(--tk-line)] pt-8">
                  <h2 className="mb-5 font-[family-name:var(--heading-font)] text-2xl font-medium text-[var(--tk-head)]">Artikel terkait</h2>
                  <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">{related.map((r) => <PostCard key={r.id} post={r} site={site} compact />)}</div>
                </section>
              )}

              {post.tags.length > 0 && (
                <div className="mt-12 border-t border-[var(--tk-line)] pt-6">
                  <Label className="mb-3">Tag</Label>
                  <div className="flex flex-wrap gap-2">{post.tags.map((t) => <Link key={t.slug} href={`/tag/${t.slug}`} className="inline-flex h-8 items-center rounded-lg bg-[var(--tk-chip)] px-3 text-[13px] text-[var(--tk-text)] transition-colors hover:text-[var(--tk-head)]">{t.name}</Link>)}</div>
                </div>
              )}
            </article>
            <div className="tk-comments">{comments}</div>
            <BackHome />
          </div>
        </div>
      </Container>
    );
  },

  Page: ({ site, page, breadcrumbs }) => {
    const wide = page.template === "full-width" || page.template === "landing";
    return (
      <Container className="pt-8">
        <article className={wide ? "" : "mx-auto max-w-3xl"}>
          {page.template !== "landing" && (
            <>
              <Crumbs items={breadcrumbs} trail />
              <h1 className="font-[family-name:var(--heading-font)] text-3xl font-medium tracking-tight text-[var(--tk-head)] sm:text-4xl">{page.title}</h1>
            </>
          )}
          {page.featuredImage && <Img img={page.featuredImage} priority className="mt-8 w-full rounded-xl object-cover" />}
          <div className="prose-cms mt-8" dangerouslySetInnerHTML={{ __html: page.contentHtml }} />
          {page.template === "contact" && <ContactSection site={site} />}
          {page.template === "sitemap" && <SitemapList site={site} />}
          {page.template !== "landing" && <BackHome />}
        </article>
      </Container>
    );
  },

  Categories: ({ site, categories, breadcrumbs }) => {
    const total = site.directory.totalPosts;
    return (
      <>
        <PageHeader
          site={site}
          crumbs={breadcrumbs}
          title="Jelajahi kategori"
          description="Pilih topik yang Anda cari. Setiap kategori berisi artikel yang dijelaskan langkah demi langkah."
          chipsLabel="Langsung ke kategori"
          stats={<><span className="text-[var(--tk-head)]">{categories.length}</span> kategori, <span className="text-[var(--tk-head)]">{total}</span> artikel</>}
        />
        <Container className="pt-10">
          {categories.length === 0 && <p className="py-16 text-center text-[var(--tk-mute)]">Belum ada kategori.</p>}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c, i) => {
              const v = catVisual(c, i);
              return (
                <section key={c.id} className="flex flex-col rounded-xl border border-[var(--tk-line)] bg-[var(--tk-card)] p-5">
                  <div className="flex items-center gap-3">
                    <v.Icon className="size-[18px] shrink-0 text-[var(--tk-mute)]" strokeWidth={1.5} />
                    <h2 className="font-[family-name:var(--heading-font)] text-lg font-medium text-[var(--tk-head)]"><Link href={`/category/${c.slug}`} className="hover:underline">{c.name}</Link></h2>
                    <span className="tk-meta ml-auto shrink-0">{c.count} artikel</span>
                  </div>
                  {c.description && <p className="mt-4 text-sm leading-relaxed text-[var(--tk-mute)]">{c.description}</p>}
                  <div className="mt-4 border-t border-[var(--tk-line)] pt-4">
                    <Label className="mb-3">Artikel terbaru</Label>
                    {c.latest.length === 0 && <p className="text-sm text-[var(--tk-mute)]">Belum ada artikel.</p>}
                    <ul className="space-y-3">
                      {c.latest.map((p) => (
                        <li key={p.url}>
                          <Link href={p.url} className="text-sm font-medium leading-snug text-[var(--tk-head)] transition-colors hover:text-[var(--tk-link)]">{p.title}</Link>
                          <p className="tk-meta mt-1">{shortDate(p.publishedAt, site)}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="min-h-4 flex-1" />
                  <Link href={`/category/${c.slug}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--tk-link)] underline-offset-4 hover:underline">Lihat semua {c.name} <ArrowRight className="size-3.5" /></Link>
                </section>
              );
            })}
          </div>
          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl border border-[var(--tk-line)] bg-[var(--tk-card)] p-6 sm:flex-row sm:items-center">
            <div>
              <p className="font-[family-name:var(--heading-font)] text-lg font-medium text-[var(--tk-head)]">Tidak menemukan topik yang Anda cari?</p>
              <p className="mt-1 text-sm text-[var(--tk-mute)]">Coba cari dengan nama aplikasi atau masalahnya</p>
            </div>
            <SearchTrigger className="tk-btn shrink-0"><Search className="size-4" /> Cari artikel</SearchTrigger>
          </div>
        </Container>
      </>
    );
  },

  NotFound: ({ site }) => (
    <section>
      <Container className="py-24 text-center">
        <p className="font-[family-name:var(--heading-font)] text-7xl font-medium text-[var(--tk-mute)]">404</p>
        <h1 className="mt-4 font-[family-name:var(--heading-font)] text-3xl font-medium text-[var(--tk-head)]">Halaman tidak ditemukan</h1>
        <p className="mt-3 text-[var(--tk-mute)]">Halaman yang Anda cari tidak ada di {site.name}. Coba cari artikelnya.</p>
        <div className="mt-8 flex justify-center gap-3">
          <SearchTrigger className="tk-btn"><Search className="size-4" /> Cari artikel</SearchTrigger>
          <Link href="/" className="tk-btn tk-btn-quiet"><ArrowLeft className="size-4" /> Beranda</Link>
        </div>
      </Container>
    </section>
  ),
};

export default theme;
