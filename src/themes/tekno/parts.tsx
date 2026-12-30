/** Server-rendered building blocks of the "Tekno" theme. */
import Link from "next/link";
import { format } from "date-fns";
import { id as localeId, enUS } from "date-fns/locale";
import { ArrowLeft, ArrowRight, Rss } from "lucide-react";
import type { Crumb, PostCardData, SiteContext } from "../types";
import { Img } from "../shared/parts";
import { catVisual } from "./visual";
import { SiteLogoImage } from "@/components/site/site-logo";

/* ---------------- helpers ---------------- */

export const shortDate = (d: Date | null, site: SiteContext) => (d ? format(new Date(d), "d MMM yyyy", { locale: site.language === "en" ? enUS : localeId }) : "");
export const longDate = (d: Date | null, site: SiteContext) => (d ? format(new Date(d), site.dateFormat, { locale: site.language === "en" ? enUS : localeId }) : "");

/** Renders "text with *highlight*"; without asterisks nothing is coloured. */
export function Highlight({ text }: { text: string }) {
  return <>{text.split(/\*([^*]+)\*/).map((p, i) => (i % 2 ? <span key={i} className="text-[var(--tk-link)]">{p}</span> : p))}</>;
}

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 sm:px-6 ${className}`}>{children}</div>;
}

/** Small label above a list or a heading, in sentence case. */
export function Label({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-[13px] font-medium text-[var(--tk-mute)] ${className}`}>{children}</p>;
}

/** The theme's signature: details written like a folder path, "Windows / 26 Des 2026 / 2 menit". */
export function MetaPath({ items, className = "" }: { items: React.ReactNode[]; className?: string }) {
  return (
    <p className={`tk-meta ${className}`}>
      {items.filter(Boolean).map((el, i) => (
        <span key={i}>{i > 0 && <span aria-hidden className="px-1.5 opacity-50">/</span>}{el}</span>
      ))}
    </p>
  );
}

/** `trail` leaves out the page itself, for pages whose title follows right below. */
export function Crumbs({ items: all, trail }: { items: Crumb[]; trail?: boolean }) {
  const items = trail ? all.slice(0, -1) : all;
  if (items.length < 2) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-5 text-sm text-[var(--tk-mute)]">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((c, i) => (
          <li key={i} className="flex items-center gap-2">
            {i > 0 && <span className="opacity-60">/</span>}
            {c.href && (trail || i < items.length - 1) ? <Link href={c.href} className="hover:text-[var(--tk-head)]">{c.label}</Link> : <span aria-current="page" className="line-clamp-1 text-[var(--tk-head)]">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Logo({ site }: { site: SiteContext }) {
  if (site.logoUrl || site.logoDarkUrl) return <SiteLogoImage site={site} />;
  const words = site.name.trim().split(/\s+/);
  let a = words[0], b = words.slice(1).join(" ");
  if (!b) { const m = a.match(/^(.+?)([A-Z][a-z0-9]+)$/); if (m) { a = m[1]; b = m[2]; } }
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 text-[var(--tk-link)]" aria-hidden>
        <path d="M4 22 11 8l5 10 5-10 7 14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M8 26h16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity=".55" />
      </svg>
      <span className="text-lg tracking-tight text-[var(--tk-head)]"><span className="font-semibold">{a}</span>{b && <span className="font-medium">{words.length > 1 ? " " : ""}{b}</span>}</span>
    </span>
  );
}

/* ---------------- category chips ---------------- */

export function CategoryChip({ cat, index }: { cat: { name: string; slug: string; count: number }; index: number }) {
  const v = catVisual(cat, index);
  return (
    <Link
      href={`/category/${cat.slug}`}
      className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--tk-line)] px-3 text-sm text-[var(--tk-head)] transition-colors hover:bg-[var(--tk-chip)]"
    >
      <v.Icon className="size-4 shrink-0 text-[var(--tk-mute)]" strokeWidth={1.5} />
      {cat.name}
      <span className="tk-meta">{cat.count}</span>
    </Link>
  );
}

/* ---------------- posts ---------------- */

/** 16:9, the shape thumbnails are made in, so text inside the picture is never cut off. */
function Thumb({ post, sizes, priority }: { post: PostCardData; sizes: string; priority?: boolean }) {
  const v = catVisual(post.categories[0] ?? { name: "", slug: "" });
  return (
    <span className="block aspect-video overflow-hidden rounded-xl bg-[var(--tk-chip)] ring-1 ring-inset ring-[var(--tk-line)]">
      {post.featuredImage ? (
        <Img img={post.featuredImage} priority={priority} sizes={sizes} className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-[var(--tk-mute)]"><v.Icon className="size-8" strokeWidth={1.25} aria-hidden /></span>
      )}
    </span>
  );
}

function PostMeta({ post, site, className }: { post: PostCardData; site: SiteContext; className?: string }) {
  const cat = post.categories[0];
  return (
    <MetaPath
      className={className}
      items={[
        cat && <Link href={`/category/${cat.slug}`} className="text-[var(--tk-text)] hover:text-[var(--tk-link)]">{cat.name}</Link>,
        post.publishedAt && shortDate(post.publishedAt, site),
        `${post.readingMinutes} menit`,
      ]}
    />
  );
}

export function PostCard({ post, site, priority, compact }: { post: PostCardData; site: SiteContext; priority?: boolean; compact?: boolean }) {
  return (
    <article className="group flex flex-col">
      <Link href={post.url} tabIndex={-1} aria-hidden><Thumb post={post} priority={priority} sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 360px" /></Link>
      <PostMeta post={post} site={site} className="mt-4" />
      <h2 className="mt-2 font-[family-name:var(--heading-font)] text-lg font-medium leading-snug text-[var(--tk-head)]">
        <Link href={post.url} className="line-clamp-3 transition-colors hover:text-[var(--tk-link)]">{post.title}</Link>
      </h2>
      {post.excerpt && !compact && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--tk-mute)]">{post.excerpt}</p>}
    </article>
  );
}

/** Top of the home page: the newest article large, the next two beside it. */
export function LeadPosts({ posts, site }: { posts: PostCardData[]; site: SiteContext }) {
  const [lead, ...side] = posts;
  if (!lead) return null;
  return (
    <div className={`grid gap-x-8 gap-y-10 ${side.length ? "lg:grid-cols-[minmax(0,1fr)_300px]" : ""}`}>
      <article className={side.length ? "" : "max-w-4xl"}>
        <Link href={lead.url} tabIndex={-1} aria-hidden><Thumb post={lead} priority sizes="(max-width:1024px) 100vw, 780px" /></Link>
        <PostMeta post={lead} site={site} className="mt-5" />
        <h2 className="mt-2 max-w-2xl text-balance font-[family-name:var(--heading-font)] text-2xl font-medium leading-tight text-[var(--tk-head)] sm:text-[2rem]">
          <Link href={lead.url} className="transition-colors hover:text-[var(--tk-link)]">{lead.title}</Link>
        </h2>
        {lead.excerpt && <p className="mt-3 line-clamp-3 max-w-2xl leading-relaxed text-[var(--tk-mute)]">{lead.excerpt}</p>}
      </article>
      {side.length > 0 && <div className="grid content-start gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-1 lg:gap-y-8">{side.map((p) => <PostCard key={p.id} post={p} site={site} priority compact />)}</div>}
    </div>
  );
}

export function CardGrid({ posts, site, eager = true }: { posts: PostCardData[]; site: SiteContext; eager?: boolean }) {
  if (!posts.length) return <p className="rounded-xl border border-dashed border-[var(--tk-line)] py-16 text-center text-[var(--tk-mute)]">Belum ada artikel di sini</p>;
  return <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{posts.map((p, i) => <PostCard key={p.id} post={p} site={site} priority={eager && i < 3} />)}</div>;
}

/* ---------------- pagination ---------------- */

function pageList(page: number, total: number): (number | "…")[] {
  const set = new Set([1, total, page, page - 1, page + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((p, i) => { if (i && p - sorted[i - 1] > 1) out.push("…"); out.push(p); });
  return out;
}

export function Pagination({ page, totalPages, basePath, query }: { page: number; totalPages: number; basePath: string; query?: string }) {
  if (totalPages <= 1) return null;
  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (query) qs.set("q", query);
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return `${basePath}${s ? `?${s}` : ""}`;
  };
  const box = "flex size-9 items-center justify-center rounded-lg border text-sm font-medium tabular-nums transition-colors";
  return (
    <nav className="mt-12 flex items-center justify-center gap-2" aria-label="Paginasi">
      {page > 1 ? <Link rel="prev" href={href(page - 1)} aria-label="Sebelumnya" className={`${box} border-[var(--tk-line)] text-[var(--tk-text)] hover:border-[var(--tk-link)]`}><ArrowLeft className="size-3.5" /></Link> : <span className={`${box} border-[var(--tk-line)] opacity-40`}><ArrowLeft className="size-3.5" /></span>}
      {pageList(page, totalPages).map((p, i) =>
        p === "…" ? <span key={`e${i}`} className="px-1 text-[var(--tk-mute)]">…</span> : (
          <Link key={p} href={href(p)} aria-current={p === page ? "page" : undefined} className={`${box} ${p === page ? "border-[var(--tk-cta)] bg-[var(--tk-cta)] text-white" : "border-[var(--tk-line)] text-[var(--tk-text)] hover:border-[var(--tk-link)]"}`}>{p}</Link>
        ),
      )}
      {page < totalPages ? <Link rel="next" href={href(page + 1)} aria-label="Berikutnya" className={`${box} border-[var(--tk-line)] text-[var(--tk-text)] hover:border-[var(--tk-link)]`}><ArrowRight className="size-3.5" /></Link> : <span className={`${box} border-[var(--tk-line)] opacity-40`}><ArrowRight className="size-3.5" /></span>}
    </nav>
  );
}

/* ---------------- page header (listings, categories) ---------------- */

export function PageHeader({ site, crumbs, badge, title, description, stats, chipsLabel, children }: {
  site: SiteContext; crumbs?: Crumb[]; badge?: string; title: React.ReactNode; description?: string | null; stats: React.ReactNode; chipsLabel: string; children?: React.ReactNode;
}) {
  const cats = site.directory.categories.filter((c) => c.count > 0 || site.directory.categories.length <= 6).slice(0, 6);
  return (
    <Container className="pt-8">
      {crumbs && <Crumbs items={crumbs} />}
      <div className="grid items-end gap-8 border-b border-[var(--tk-line)] pb-8 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          {badge && <Label className="mb-2">{badge}</Label>}
          <h1 className="text-balance font-[family-name:var(--heading-font)] text-3xl font-medium leading-tight tracking-tight text-[var(--tk-head)] sm:text-[2.5rem]">{title}</h1>
          {description && <p className="mt-3 max-w-2xl leading-relaxed text-[var(--tk-mute)]">{description}</p>}
          <p className="mt-4 text-sm tabular-nums text-[var(--tk-mute)]">{stats}</p>
          {children}
        </div>
        {cats.length > 0 && (
          <div className="md:max-w-sm">
            <Label className="mb-3">{chipsLabel}</Label>
            <div className="flex flex-wrap gap-2">{cats.map((c, i) => <CategoryChip key={c.slug} cat={c} index={i} />)}</div>
          </div>
        )}
      </div>
    </Container>
  );
}

/* ---------------- footer ---------------- */

function SocialIcon({ network }: { network: string }) {
  const p = { viewBox: "0 0 24 24", className: "size-4", fill: "currentColor", "aria-hidden": true } as const;
  switch (network) {
    case "facebook": return <svg {...p}><path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6V21h3.1z" /></svg>;
    case "instagram": return <svg {...p} fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" /></svg>;
    case "youtube": return <svg {...p}><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3L10 15z" /></svg>;
    case "twitter": return <svg {...p}><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z" /></svg>;
    default: return <span className="text-xs font-bold uppercase">{network.slice(0, 2)}</span>;
  }
}

function FooterHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="tk-label mb-4 text-sm font-medium text-[var(--tk-head)]">{children}</h3>;
}

export function Footer({ site }: { site: SiteContext }) {
  const { categories, recentPosts, owner } = site.directory;
  const year = new Date().getFullYear();
  return (
    <footer className="mt-20 border-t border-[var(--tk-line)] bg-[var(--tk-foot)]">
      <Container className="py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.9fr_0.8fr_1.4fr]">
          <div>
            <Link href="/"><Logo site={site} /></Link>
            {site.tagline && <p className="mt-4 max-w-xs text-sm leading-relaxed text-[var(--tk-mute)]">{site.tagline}</p>}
            {owner && (
              <Link href={`/author/${owner.username}`} className="mt-6 flex items-center gap-3">
                {owner.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={owner.avatarUrl} alt="" className="size-10 rounded-full object-cover" />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded-full bg-[var(--tk-chip)] text-sm font-medium text-[var(--tk-head)]">{owner.name.slice(0, 1)}</span>
                )}
                <span className="leading-tight"><span className="block text-xs text-[var(--tk-mute)]">Dikelola oleh</span><span className="mt-0.5 block text-sm font-medium text-[var(--tk-head)]">{owner.name}</span></span>
              </Link>
            )}
            <Label className="mb-3 mt-6">Ikuti kami</Label>
            <div className="flex gap-2">
              <a href="/feed.xml" aria-label="RSS" className="tk-square"><Rss className="size-4" /></a>
              {site.social.map((s) => (
                <a key={s.network} href={s.url} target="_blank" rel="noopener noreferrer me" aria-label={s.network} className="tk-square"><SocialIcon network={s.network} /></a>
              ))}
            </div>
          </div>

          {categories.length > 0 && (
            <div>
              <FooterHeading>Kategori</FooterHeading>
              <ul className="space-y-2.5 text-sm">
                {categories.slice(0, 8).map((c) => (
                  <li key={c.slug}>
                    <Link href={`/category/${c.slug}`} className="text-[var(--tk-mute)] transition-colors hover:text-[var(--tk-head)]">{c.name} <span className="tk-meta ml-1">{c.count}</span></Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {site.footerMenu.length > 0 && (
            <div>
              <FooterHeading>Halaman</FooterHeading>
              <ul className="space-y-2.5 text-sm">
                {site.footerMenu.map((m) => <li key={m.id}><Link href={m.url} target={m.openInNewTab ? "_blank" : undefined} className="text-[var(--tk-mute)] transition-colors hover:text-[var(--tk-head)]">{m.label}</Link></li>)}
              </ul>
            </div>
          )}

          {recentPosts.length > 0 && (
            <div>
              <FooterHeading>Artikel terbaru</FooterHeading>
              <ul className="space-y-3.5">
                {recentPosts.map((p) => (
                  <li key={p.id}>
                    <Link href={p.url} className="group flex items-center gap-3">
                      {p.featuredImage && <span className="block aspect-video w-20 shrink-0 overflow-hidden rounded-md bg-[var(--tk-chip)]"><Img img={p.featuredImage} sizes="80px" className="size-full object-cover" /></span>}
                      <span className="line-clamp-2 text-sm leading-snug text-[var(--tk-mute)] transition-colors group-hover:text-[var(--tk-head)]">{p.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-[var(--tk-line)] pt-6 text-xs text-[var(--tk-mute)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {site.name}. Semua hak dilindungi.</p>
          <p>
            {site.config.footerText}
            {site.config.showPoweredBy && <>{site.config.footerText ? " · " : ""}Dibuat dengan <span className="text-[var(--tk-head)]">Modern CMS</span></>}
          </p>
        </div>
      </Container>
    </footer>
  );
}
