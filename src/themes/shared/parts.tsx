/** Server-rendered building blocks shared by the bundled themes. */
import Link from "next/link";
import { format } from "date-fns";
import { id as localeId, enUS } from "date-fns/locale";
import { ChevronRight, Search } from "lucide-react";
import type { Crumb, PostCardData, SiteContext, WidgetData, ThemeConfig } from "../types";
import { sanitizeContent } from "@/lib/sanitize";
import { AdSlot } from "@/components/site/ad-slot";

const FONTS: Record<ThemeConfig["bodyFont"], string> = {
  inter: "var(--font-inter), ui-sans-serif, system-ui, sans-serif",
  system: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
  serif: "var(--font-serif-display), ui-serif, Georgia, serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
};

/** Injects the theme's CSS variables + admin custom CSS. */
export function ThemeStyle({ config }: { config: ThemeConfig }) {
  const css = `
.theme-root{--primary:${config.primaryColor};--accent:${config.accentColor};--t-body-font:${FONTS[config.bodyFont]};--heading-font:${FONTS[config.headingFont]};--t-muted:var(--muted-foreground);--t-soft:var(--muted);font-family:var(--t-body-font);font-size:${config.baseFontSize}px}
.dark .theme-root{--primary:color-mix(in srgb, ${config.primaryColor} 70%, white)}
.theme-root h1,.theme-root h2,.theme-root h3,.theme-root .t-heading{font-family:var(--heading-font)}
${config.customCss}`;
  // First visit only: apply the theme's preferred colour mode (the visitor's own toggle wins afterwards).
  const mode = config.colorMode === "system" ? null : config.colorMode;
  const script = mode
    ? `try{if(!localStorage.getItem("theme")){localStorage.setItem("theme","${mode}");var d=document.documentElement;d.classList.remove("light","dark");d.classList.add("${mode}");d.style.colorScheme="${mode}"}}catch(e){}`
    : null;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {script && <script dangerouslySetInnerHTML={{ __html: script }} />}
    </>
  );
}

export function formatDate(d: Date | null, site: Pick<SiteContext, "dateFormat" | "language">) {
  if (!d) return "";
  return format(new Date(d), site.dateFormat, { locale: site.language === "en" ? enUS : localeId });
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-sm text-[var(--t-muted)]">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((c, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5 opacity-60" />}
            {c.href && i < items.length - 1 ? <Link href={c.href} className="hover:text-[var(--primary)]">{c.label}</Link> : <span aria-current="page" className="line-clamp-1">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Img({ img, className, sizes = "(max-width: 768px) 100vw, 768px", priority }: { img: NonNullable<PostCardData["featuredImage"]>; className?: string; sizes?: string; priority?: boolean }) {
  // Variants are generated at upload as <name>-<w>w.webp next to the original.
  const widths = [320, 640, 1024, 1600].filter((w) => !img.width || w < img.width);
  const srcSet = [...widths.map((w) => `${img.url.replace(/\.webp$/, `-${w}w.webp`)} ${w}w`), img.width ? `${img.url} ${img.width}w` : ""].filter(Boolean).join(", ");
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={img.url}
      srcSet={img.url.endsWith(".webp") ? srcSet : undefined}
      sizes={sizes}
      alt={img.alt ?? ""}
      width={img.width ?? undefined}
      height={img.height ?? undefined}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={className}
    />
  );
}

export function PostMeta({ post, site }: { post: PostCardData; site: SiteContext }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-sm text-[var(--t-muted)]">
      {post.author && <Link href={`/author/${post.author.username}`} className="font-medium hover:text-[var(--primary)]">{post.author.name}</Link>}
      {post.author && post.publishedAt && <span>·</span>}
      {post.publishedAt && <time dateTime={new Date(post.publishedAt).toISOString()}>{formatDate(post.publishedAt, site)}</time>}
    </div>
  );
}

export function CategoryPills({ cats }: { cats: { name: string; slug: string }[] }) {
  if (!cats.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {cats.map((c) => <Link key={c.slug} href={`/category/${c.slug}`} className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)] hover:underline">{c.name}</Link>)}
    </div>
  );
}

export function PostCardList({ post, site }: { post: PostCardData; site: SiteContext }) {
  return (
    <article className="group grid gap-5 py-7 sm:grid-cols-[1fr_200px] sm:items-center">
      <div className="space-y-2">
        <CategoryPills cats={post.categories} />
        <h2 className="t-heading text-xl font-bold leading-snug tracking-tight sm:text-2xl"><Link href={post.url} className="hover:text-[var(--primary)]">{post.title}</Link></h2>
        {post.excerpt && <p className="line-clamp-2 text-[var(--t-muted)]">{post.excerpt}</p>}
        <PostMeta post={post} site={site} />
      </div>
      {post.featuredImage && (
        <Link href={post.url} className="order-first overflow-hidden rounded-xl sm:order-none" tabIndex={-1}>
          <Img img={post.featuredImage} sizes="200px" className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        </Link>
      )}
    </article>
  );
}

export function PostCardGrid({ post, site, large }: { post: PostCardData; site: SiteContext; large?: boolean }) {
  return (
    <article className="group flex flex-col gap-3">
      <Link href={post.url} className="overflow-hidden rounded-xl bg-[var(--t-soft)]" tabIndex={-1}>
        {post.featuredImage ? (
          <Img img={post.featuredImage} priority={large} sizes={large ? "(max-width:768px) 100vw, 66vw" : "(max-width:768px) 100vw, 33vw"} className={`${large ? "aspect-[16/9]" : "aspect-[3/2]"} w-full object-cover transition duration-300 group-hover:scale-[1.03]`} />
        ) : (
          <div className={`${large ? "aspect-[16/9]" : "aspect-[3/2]"} flex items-center justify-center bg-gradient-to-br from-[var(--primary)]/15 to-[var(--accent)]/15 p-6 text-center font-bold text-[var(--primary)]`}>{post.title}</div>
        )}
      </Link>
      <CategoryPills cats={post.categories} />
      <h2 className={`t-heading font-bold leading-snug tracking-tight ${large ? "text-2xl sm:text-3xl" : "text-lg"}`}><Link href={post.url} className="hover:text-[var(--primary)]">{post.title}</Link></h2>
      {post.excerpt && <p className={`text-[var(--t-muted)] ${large ? "line-clamp-3" : "line-clamp-2 text-sm"}`}>{post.excerpt}</p>}
      <PostMeta post={post} site={site} />
    </article>
  );
}

export function PostsList({ posts, site, layout }: { posts: PostCardData[]; site: SiteContext; layout: "list" | "grid" }) {
  if (!posts.length) return <p className="py-16 text-center text-[var(--t-muted)]">Belum ada artikel di sini.</p>;
  return layout === "grid" ? (
    <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2">{posts.map((p) => <PostCardGrid key={p.id} post={p} site={site} />)}</div>
  ) : (
    <div className="divide-y">{posts.map((p) => <PostCardList key={p.id} post={p} site={site} />)}</div>
  );
}

export function Pager({ page, totalPages, basePath, query }: { page: number; totalPages: number; basePath: string; query?: string }) {
  if (totalPages <= 1) return null;
  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (query) qs.set("q", query);
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return `${basePath}${s ? `?${s}` : ""}`;
  };
  return (
    <nav className="mt-10 flex items-center justify-between border-t pt-6 text-sm" aria-label="Paginasi">
      {page > 1 ? <Link rel="prev" href={href(page - 1)} className="rounded-lg border px-4 py-2 hover:bg-[var(--t-soft)]">← Sebelumnya</Link> : <span />}
      <span className="text-[var(--t-muted)]">Halaman {page} dari {totalPages}</span>
      {page < totalPages ? <Link rel="next" href={href(page + 1)} className="rounded-lg border px-4 py-2 hover:bg-[var(--t-soft)]">Berikutnya →</Link> : <span />}
    </nav>
  );
}

const SOCIAL_LABELS: Record<string, string> = { facebook: "Facebook", twitter: "X / Twitter", instagram: "Instagram", youtube: "YouTube", linkedin: "LinkedIn", github: "GitHub" };

export function SocialLinks({ links }: { links: { network: string; url: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((l) => (
        <a key={l.network} href={l.url} target="_blank" rel="noopener noreferrer me" className="rounded-full border px-3 py-1 text-xs font-medium text-[var(--t-muted)] hover:border-[var(--primary)] hover:text-[var(--primary)]">
          {SOCIAL_LABELS[l.network] ?? l.network}
        </a>
      ))}
    </div>
  );
}

export function Widget({ w, site }: { w: WidgetData; site: SiteContext }) {
  return (
    <section className="space-y-3">
      {w.title && <h3 className="t-heading text-sm font-bold uppercase tracking-wider">{w.title}</h3>}
      {w.type === "search" && (
        <form action="/search" role="search" className="flex items-center gap-2 rounded-lg border px-3 focus-within:ring-2 focus-within:ring-[var(--primary)]/30">
          <Search className="size-4 opacity-50" />
          <input name="q" placeholder="Cari artikel…" aria-label="Cari" className="h-10 flex-1 bg-transparent text-sm outline-none" />
        </form>
      )}
      {(w.type === "recent_posts" || w.type === "popular_posts") && (
        <ul className="space-y-3">
          {w.posts.map((p, i) => (
            <li key={p.id} className="flex gap-3">
              {w.type === "popular_posts" && <span className="t-heading text-2xl font-bold leading-none text-[var(--primary)]/30">{i + 1}</span>}
              <div>
                <Link href={p.url} className="text-sm font-medium leading-snug hover:text-[var(--primary)]">{p.title}</Link>
                <p className="text-xs text-[var(--t-muted)]">{formatDate(p.publishedAt, site)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {w.type === "categories" && (
        <ul className="space-y-1.5 text-sm">
          {w.categories.map((c) => (
            <li key={c.slug} className="flex justify-between"><Link href={`/category/${c.slug}`} className="hover:text-[var(--primary)]">{c.name}</Link><span className="text-[var(--t-muted)]">{c.count}</span></li>
          ))}
        </ul>
      )}
      {w.type === "tags" && (
        <div className="flex flex-wrap gap-1.5">{w.tags.map((t) => <Link key={t.slug} href={`/tag/${t.slug}`} className="rounded-full bg-[var(--t-soft)] px-2.5 py-1 text-xs hover:bg-[var(--primary)] hover:text-white">#{t.name}</Link>)}</div>
      )}
      {w.type === "social" && <SocialLinks links={w.links} />}
      {w.type === "html" && <div className="prose-cms text-sm" dangerouslySetInnerHTML={{ __html: sanitizeContent(w.html) }} />}
    </section>
  );
}

export function Sidebar({ site }: { site: SiteContext }) {
  if (!site.sidebarWidgets.length) return null;
  // AdSense forbids ads in floating/sticky boxes: the sidebar stops being sticky when it carries an ad.
  const ad = site.ads?.slots.sidebar ? site.ads : null;
  return (
    <aside className={`space-y-10 ${ad ? "" : "lg:sticky lg:top-24 lg:self-start"}`}>
      {site.sidebarWidgets.map((w) => <Widget key={w.id} w={w} site={site} />)}
      <AdSlot ads={ad} placement="sidebar" />
    </aside>
  );
}

/** Main column + optional sidebar, according to theme config. */
export function WithSidebar({ site, children, force }: { site: SiteContext; children: React.ReactNode; force?: "none" }) {
  const pos = force ?? site.config.sidebar;
  if (pos === "none" || !site.sidebarWidgets.length) return <div className="mx-auto max-w-3xl">{children}</div>;
  return (
    <div className={`grid gap-12 lg:grid-cols-[1fr_300px] ${pos === "left" ? "lg:[&>aside]:order-first lg:grid-cols-[300px_1fr]" : ""}`}>
      <div className="min-w-0">{children}</div>
      <Sidebar site={site} />
    </div>
  );
}
