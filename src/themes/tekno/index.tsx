/**
 * "Tekno" – dark tech blog theme with selectable palettes (palettes.ts): serif headings,
 * 3-column card grid, search palette (⌘K), sticky table of contents,
 * category index and a rich footer.
 */
import { SitemapList } from "@/components/site/sitemap-list";
import { BackHome } from "@/components/site/back-home";
import { ContactSection } from "@/components/site/contact-section";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, ChevronRight, Search } from "lucide-react";
import type { ListingProps, SiteContext, ThemeModule } from "../types";
import { THEME_MANIFESTS } from "../manifests";
import { Img } from "../shared/parts";
import { ThemeToggle } from "../shared/client";
import { slugify } from "@/lib/utils";
import { SearchPalette, SearchTrigger, TkMobileNav, TkNav, Toc } from "./client";
import { Badge, CardGrid, CategoryChip, Container, Crumbs, Footer, Glow, Highlight, Logo, PageHeader, Pagination, PostCard, longDate, shortDate } from "./parts";
import { catVisual, tint } from "./visual";
import { paletteCss } from "./palettes";
import { ListingAds } from "@/components/site/ad-slot";

/* ---------------- styles ---------------- */

const CSS = `
.tk,.tk-vars{--tk-accent-soft:color-mix(in srgb,var(--tk-link) 11%,transparent);--tk-dot:color-mix(in srgb,var(--tk-link) 15%,transparent);--tk-glow:color-mix(in srgb,var(--tk-cta) 14%,transparent)}
.dark .tk,.dark .tk-vars{--tk-glow:color-mix(in srgb,var(--tk-cta) 24%,transparent)}
.back-to-top{background:var(--tk-cta);color:#fff;box-shadow:0 10px 25px -5px var(--tk-glow),0 4px 10px -4px rgba(0,0,0,.4)}
.tk{background:var(--tk-bg);color:var(--tk-text)}
.tk ::selection{background:color-mix(in srgb,var(--tk-link) 35%,transparent)}
.tk-glow{background-image:radial-gradient(var(--tk-dot) 1px,transparent 1px),radial-gradient(ellipse 60% 70% at 50% 0%,var(--tk-glow),transparent 70%);background-size:22px 22px,100% 100%}
.tk-header{background:color-mix(in srgb,var(--tk-bg) 82%,transparent);backdrop-filter:saturate(160%) blur(12px)}
.tk-footer{background:radial-gradient(ellipse 70% 120% at 85% 0%,var(--tk-glow),transparent 60%),color-mix(in srgb,var(--tk-card) 70%,var(--tk-bg))}
.tk-toc{scrollbar-width:thin;scrollbar-color:var(--tk-line) transparent}
.tk .prose-cms{color:var(--tk-text);font-size:1.0625rem;line-height:1.8}
.tk .prose-cms h2,.tk .prose-cms h3,.tk .prose-cms h4{color:var(--tk-head);font-weight:600;scroll-margin-top:5.5rem}
.tk .prose-cms h2{font-size:1.65em;margin-top:2em}
.tk .prose-cms strong{color:var(--tk-head)}
.tk .prose-cms a{color:var(--tk-link)}
.tk .prose-cms blockquote{font-style:normal;color:var(--tk-text);border:1px solid color-mix(in srgb,var(--tk-link) 35%,transparent);border-left-width:1px;background:var(--tk-accent-soft);border-radius:14px;padding:1.1em 1.3em}
.tk .prose-cms table{border-collapse:separate;border-spacing:0;border:1px solid var(--tk-line);border-radius:12px;overflow:hidden;font-size:.92em}
.tk .prose-cms th,.tk .prose-cms td{border:0;border-bottom:1px solid var(--tk-line);padding:.7em .9em}
.tk .prose-cms tr:last-child td{border-bottom:0}
.tk .prose-cms th{background:var(--tk-chip);color:var(--tk-head)}
.tk .prose-cms code{background:var(--tk-chip);color:var(--tk-head)}
.tk .prose-cms pre{background:var(--tk-pre);border:1px solid var(--tk-line)}
.tk .prose-cms img{border-radius:14px}
.tk .prose-cms hr{border-top-color:var(--tk-line)}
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

const BADGES: Record<NonNullable<ListingProps["kind"]>, string> = { home: "", category: "Kategori", tag: "Tag", search: "Pencarian", archive: "Arsip", author: "Penulis" };

/* ---------------- listing ---------------- */

function ListingView(p: ListingProps & { badge?: string; title?: string; description?: string | null }) {
  const kind = p.kind ?? "category";
  const badge = p.badge ?? (BADGES[kind] || p.site.config.heroBadge || "Blog");
  const total = p.total ?? p.posts.length;
  return (
    <>
      <PageHeader
        site={p.site}
        crumbs={kind === "home" ? undefined : p.breadcrumbs}
        badge={badge}
        title={p.title ?? p.heading ?? "Artikel"}
        description={p.description ?? p.description}
        chipsLabel="Jelajahi kategori"
        stats={<><b className="text-[var(--tk-head)]">{total}</b> artikel <span className="opacity-50">·</span> Halaman <b className="text-[var(--tk-head)]">{p.page}</b> dari {p.totalPages}</>}
      >
        {kind === "search" && (
          <form action="/search" role="search" className="mt-5 flex max-w-lg gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--tk-line)] bg-[var(--tk-card)] px-3 focus-within:border-[var(--tk-link)]">
              <Search className="size-4 text-[var(--tk-mute)]" />
              <input name="q" defaultValue={p.query} placeholder="Ketik kata kunci…" aria-label="Kata kunci" className="h-11 flex-1 bg-transparent outline-none" autoFocus={!p.query} />
            </div>
            <button className="rounded-xl bg-[var(--tk-cta)] px-5 text-sm font-semibold text-white hover:brightness-110">Cari</button>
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
            <span className="hidden h-5 w-px bg-[var(--tk-line)] lg:block" />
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
    if (p.page > 1) return <ListingView {...p} kind="home" badge={c.heroBadge || "Blog"} title="Artikel Terbaru" description={c.heroDescription || site.tagline} />;
    const title = c.heroTitle || site.tagline || site.name;
    const desc = c.heroDescription || (c.heroTitle ? site.tagline : "");
    const { categories, popularTags, totalPosts } = site.directory;
    const shown = categories.filter((x) => x.count > 0);
    return (
      <>
        <section className="relative isolate overflow-hidden">
          <Glow />
          <Container className="py-16 text-center sm:py-20">
            <Badge>{c.heroBadge || site.name}</Badge>
            <h1 className="mx-auto mt-6 max-w-3xl font-[family-name:var(--heading-font)] text-4xl font-semibold leading-[1.1] tracking-tight text-[var(--tk-head)] sm:text-5xl lg:text-[3.4rem]">
              <Highlight text={title} />
            </h1>
            {desc && <p className="mx-auto mt-5 max-w-xl leading-relaxed text-[var(--tk-mute)]">{desc}</p>}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a href="#artikel" className="inline-flex items-center gap-2 rounded-xl bg-[var(--tk-cta)] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[var(--tk-glow)] transition hover:brightness-110">Jelajahi artikel <ArrowDown className="size-4" /></a>
              <span className="inline-flex items-center gap-2 rounded-xl border border-[var(--tk-line)] bg-[var(--tk-chip)]/60 px-4 py-2.5 text-sm text-[var(--tk-mute)]">
                <b className="text-[var(--tk-head)]">{totalPosts}{totalPosts >= 10 ? "+" : ""}</b> artikel
                <b className="ml-2 text-[var(--tk-head)]">{categories.length}</b> kategori
              </span>
            </div>
          </Container>
        </section>

        <Container>
          <div id="artikel" className="scroll-mt-24">
            <CardGrid posts={p.posts} site={site} />
            <ListingAds ads={site.ads} kind="home" />
            <Pagination page={p.page} totalPages={p.totalPages} basePath={p.basePath} />
          </div>

          {(shown.length > 0 || popularTags.length > 0) && (
            <section className="mt-16 border-t border-[var(--tk-line)] pt-10">
              <div className="mb-6 flex items-center justify-between gap-4">
                <h2 className="flex items-center gap-2.5 font-[family-name:var(--heading-font)] text-xl font-semibold text-[var(--tk-head)]"><span className="size-2 rounded-full bg-[var(--tk-link)]" />Telusuri Topik</h2>
                <Link href="/category" className="inline-flex items-center gap-1.5 rounded-full border border-[var(--tk-line)] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--tk-head)] hover:border-[var(--tk-link)]/60">Lihat semua <ArrowRight className="size-3" /></Link>
              </div>
              {shown.length > 0 && (
                <>
                  <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--tk-mute)]">Kategori</p>
                  <div className="flex flex-wrap gap-2.5">{shown.map((cat, i) => <CategoryChip key={cat.slug} cat={cat} index={i} />)}</div>
                </>
              )}
              {popularTags.length > 0 && (
                <>
                  <p className="mb-3 mt-7 text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--tk-mute)]">Topik populer</p>
                  <div className="flex flex-wrap gap-2">
                    {popularTags.map((t) => <Link key={t.slug} href={`/tag/${t.slug}`} className="rounded-lg border border-[var(--tk-line)] px-3 py-1.5 text-xs text-[var(--tk-text)] hover:border-[var(--tk-link)]/60 hover:text-[var(--tk-head)]">#{t.name}</Link>)}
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
    const cat = post.categories[0];
    const crumbs = breadcrumbs.map((b, i) => (i === 1 && cat ? { ...b, label: cat.name.toUpperCase() } : b));
    const hasToc = toc.length >= 2;
    return (
      <Container className="pb-4 pt-8">
        <div className={hasToc ? "grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] xl:gap-14" : ""}>
          {hasToc && <aside className="hidden lg:block"><Toc items={toc} /></aside>}
          <div className={`min-w-0 ${hasToc ? "max-w-3xl" : "mx-auto max-w-3xl"}`}>
            <article>
              <Crumbs items={crumbs} />
              {cat && <Link href={`/category/${cat.slug}`} className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--tk-link)] hover:underline">{cat.name}</Link>}
              <h1 className="mt-3 font-[family-name:var(--heading-font)] text-3xl font-semibold leading-tight tracking-tight text-[var(--tk-head)] sm:text-[2.6rem]">{post.title}</h1>
              <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-[var(--tk-line)] pb-6 text-sm text-[var(--tk-mute)]">
                {[
                  post.author && (
                    <span key="a">
                      {[post.author, ...(post.coAuthors ?? [])].map((a, i, all) => (
                        <span key={a.username}>
                          {i > 0 && (i === all.length - 1 ? " & " : ", ")}
                          <Link href={`/author/${a.username}`} className="font-semibold text-[var(--tk-head)] hover:text-[var(--tk-link)]">{a.name}</Link>
                        </span>
                      ))}
                    </span>
                  ),
                  post.publishedAt && <time key="d" dateTime={new Date(post.publishedAt).toISOString()}>{longDate(post.publishedAt, site)}</time>,
                  <span key="r">{post.readingMinutes} menit baca</span>,
                ]
                  .filter(Boolean)
                  .flatMap((el, i) => (i ? [<span key={`s${i}`} aria-hidden>·</span>, el] : [el]))}
              </div>
              {post.featuredImage && (
                <figure className="mt-8 overflow-hidden rounded-2xl border border-[var(--tk-line)]">
                  <Img img={post.featuredImage} priority className="w-full object-cover" sizes="(max-width: 1024px) 100vw, 768px" />
                </figure>
              )}
              <div className="prose-cms mt-8" dangerouslySetInnerHTML={{ __html: html }} />

              {post.author && (
                <aside className="mt-12 rounded-2xl border border-[var(--tk-line)] bg-[var(--tk-card)] p-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--tk-mute)]">Ditulis oleh</p>
                  <div className="mt-3 flex items-start gap-4">
                    {post.author.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={post.author.avatarUrl} alt="" className="size-12 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--tk-grad-a)] to-[var(--tk-grad-b)] text-lg font-bold text-white">{post.author.name.slice(0, 1)}</span>
                    )}
                    <div>
                      <p className="font-[family-name:var(--heading-font)] text-lg font-semibold text-[var(--tk-head)]">{post.author.name}</p>
                      {post.author.bio && <p className="mt-1 text-sm leading-relaxed text-[var(--tk-mute)]">{post.author.bio}</p>}
                      <Link href={`/author/${post.author.username}`} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--tk-link)] hover:underline">Profil penulis <ArrowRight className="size-3.5" /></Link>
                    </div>
                  </div>
                </aside>
              )}

              {(adjacent?.prev || adjacent?.next) && (
                <nav className="mt-8 grid gap-4 border-t border-[var(--tk-line)] pt-6 sm:grid-cols-2" aria-label="Artikel lainnya">
                  {adjacent.prev ? (
                    <Link href={adjacent.prev.url} rel="prev" className="group rounded-xl border border-[var(--tk-line)] p-4 hover:border-[var(--tk-link)]/50">
                      <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--tk-mute)]"><ArrowLeft className="size-3" /> Sebelumnya</span>
                      <span className="mt-1.5 line-clamp-2 block font-medium text-[var(--tk-head)] group-hover:text-[var(--tk-link)]">{adjacent.prev.title}</span>
                    </Link>
                  ) : <span />}
                  {adjacent.next && (
                    <Link href={adjacent.next.url} rel="next" className="group rounded-xl border border-[var(--tk-line)] p-4 text-right hover:border-[var(--tk-link)]/50">
                      <span className="flex items-center justify-end gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--tk-mute)]">Selanjutnya <ArrowRight className="size-3" /></span>
                      <span className="mt-1.5 line-clamp-2 block font-medium text-[var(--tk-head)] group-hover:text-[var(--tk-link)]">{adjacent.next.title}</span>
                    </Link>
                  )}
                </nav>
              )}

              {related.length > 0 && (
                <section className="mt-12 border-t border-[var(--tk-line)] pt-8">
                  <h2 className="mb-5 font-[family-name:var(--heading-font)] text-xl font-semibold text-[var(--tk-head)]">Artikel Terkait</h2>
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{related.map((r) => <PostCard key={r.id} post={r} site={site} />)}</div>
                </section>
              )}

              {post.tags.length > 0 && (
                <div className="mt-12 border-t border-[var(--tk-line)] pt-6">
                  <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--tk-mute)]">Tag</p>
                  <div className="flex flex-wrap gap-2">{post.tags.map((t) => <Link key={t.slug} href={`/tag/${t.slug}`} className="rounded-lg border border-[var(--tk-line)] px-3 py-1.5 text-xs text-[var(--tk-text)] hover:border-[var(--tk-link)]/60">{t.name}</Link>)}</div>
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
              <Crumbs items={breadcrumbs} />
              <h1 className="font-[family-name:var(--heading-font)] text-3xl font-semibold tracking-tight text-[var(--tk-head)] sm:text-4xl">{page.title}</h1>
            </>
          )}
          {page.featuredImage && <Img img={page.featuredImage} priority className="mt-8 w-full rounded-2xl border border-[var(--tk-line)] object-cover" />}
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
          badge="Kategori"
          title="Jelajahi Kategori"
          description="Pilih topik yang Anda cari. Setiap kategori berisi artikel yang dijelaskan langkah demi langkah."
          chipsLabel="Langsung ke kategori"
          stats={<><b className="text-[var(--tk-head)]">{categories.length}</b> kategori <span className="opacity-50">·</span> <b className="text-[var(--tk-head)]">{total}</b> artikel</>}
        />
        <Container className="pt-10">
          {categories.length === 0 && <p className="py-16 text-center text-[var(--tk-mute)]">Belum ada kategori.</p>}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c, i) => {
              const v = catVisual(c, i);
              return (
                <section key={c.id} className="flex flex-col rounded-2xl border border-[var(--tk-line)] bg-[var(--tk-card)] p-5" style={{ borderTop: `2px solid ${v.color}` }}>
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl" style={{ background: tint(v.color, 15), color: v.color }}><v.Icon className="size-5" /></span>
                    <h2 className="font-[family-name:var(--heading-font)] text-lg font-semibold text-[var(--tk-head)]"><Link href={`/category/${c.slug}`} className="hover:underline">{c.name}</Link></h2>
                    <span className="rounded-full bg-[var(--tk-chip)] px-2 py-0.5 text-[11px] text-[var(--tk-mute)]">{c.count} artikel</span>
                  </div>
                  {c.description && <p className="mt-4 text-sm leading-relaxed text-[var(--tk-mute)]">{c.description}</p>}
                  <div className="mt-4 border-t border-[var(--tk-line)] pt-4">
                    <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--tk-mute)]">Artikel terbaru</p>
                    {c.latest.length === 0 && <p className="text-sm text-[var(--tk-mute)]">Belum ada artikel.</p>}
                    <ul className="space-y-3">
                      {c.latest.map((p) => (
                        <li key={p.url} className="flex gap-2">
                          <ChevronRight className="mt-0.5 size-4 shrink-0" style={{ color: v.color }} />
                          <div>
                            <Link href={p.url} className="text-sm font-semibold leading-snug text-[var(--tk-head)] hover:underline">{p.title}</Link>
                            <p className="text-xs text-[var(--tk-mute)]">{shortDate(p.publishedAt, site)}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="min-h-4 flex-1" />
                  <Link href={`/category/${c.slug}`} className="inline-flex items-center gap-1 text-sm font-semibold hover:underline" style={{ color: v.color }}>Lihat semua {c.name} <ArrowRight className="size-3.5" /></Link>
                </section>
              );
            })}
          </div>
          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[var(--tk-line)] bg-[var(--tk-card)] p-6 sm:flex-row sm:items-center">
            <div>
              <p className="font-[family-name:var(--heading-font)] text-lg font-semibold text-[var(--tk-head)]">Tidak menemukan topik yang Anda cari?</p>
              <p className="mt-1 text-sm text-[var(--tk-mute)]">Seluruh artikel bisa ditelusuri lewat pencarian — coba dengan kata kunci, misalnya nama aplikasi atau masalahnya.</p>
            </div>
            <SearchTrigger className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[var(--tk-cta)] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110"><Search className="size-4" /> Cari artikel</SearchTrigger>
          </div>
        </Container>
      </>
    );
  },

  NotFound: ({ site }) => (
    <section className="relative isolate">
      <Glow />
      <Container className="py-24 text-center">
        <p className="font-[family-name:var(--heading-font)] text-7xl font-semibold text-[var(--tk-link)]/40">404</p>
        <h1 className="mt-4 font-[family-name:var(--heading-font)] text-3xl font-semibold text-[var(--tk-head)]">Halaman tidak ditemukan</h1>
        <p className="mt-3 text-[var(--tk-mute)]">Halaman yang Anda cari tidak ada di {site.name}. Coba cari artikelnya.</p>
        <div className="mt-8 flex justify-center gap-3">
          <SearchTrigger className="inline-flex items-center gap-2 rounded-xl bg-[var(--tk-cta)] px-5 py-2.5 text-sm font-semibold text-white"><Search className="size-4" /> Cari artikel</SearchTrigger>
          <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-[var(--tk-line)] px-5 py-2.5 text-sm font-semibold text-[var(--tk-head)]"><ArrowLeft className="size-4" /> Beranda</Link>
        </div>
      </Container>
    </section>
  ),
};

export default theme;
