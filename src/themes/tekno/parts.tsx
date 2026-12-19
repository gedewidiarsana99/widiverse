/** Server-rendered building blocks of the "Tekno" theme. */
import Link from "next/link";
import { format } from "date-fns";
import { id as localeId, enUS } from "date-fns/locale";
import { ArrowLeft, ArrowRight, Calendar, Clock, FileText, Info, Mail, Network, Rss, ShieldCheck, User } from "lucide-react";
import type { Crumb, PostCardData, SiteContext } from "../types";
import { Img } from "../shared/parts";
import { catVisual } from "./visual";

/* ---------------- helpers ---------------- */

export const shortDate = (d: Date | null, site: SiteContext) => (d ? format(new Date(d), "d MMM yyyy", { locale: site.language === "en" ? enUS : localeId }) : "");
export const longDate = (d: Date | null, site: SiteContext) => (d ? format(new Date(d), site.dateFormat, { locale: site.language === "en" ? enUS : localeId }) : "");

/** Renders "text with *highlight*"; without asterisks the last word is highlighted. */
export function Highlight({ text }: { text: string }) {
  const parts = text.split(/\*([^*]+)\*/);
  if (parts.length === 1) {
    const m = text.match(/^(.*\s)?(\S+?)([.!?]?)$/);
    if (!m) return <>{text}</>;
    return <>{m[1]}<span className="text-[var(--tk-link)]">{m[2]}</span>{m[3]}</>;
  }
  return <>{parts.map((p, i) => (i % 2 ? <span key={i} className="text-[var(--tk-link)]">{p}</span> : p))}</>;
}

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 sm:px-6 ${className}`}>{children}</div>;
}

export function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[var(--tk-link)]/25 bg-[var(--tk-accent-soft)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--tk-link)]">
      <span className="size-1.5 rounded-full bg-[var(--tk-link)]" />
      {children}
    </span>
  );
}

export function Crumbs({ items }: { items: Crumb[] }) {
  if (items.length < 2) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-5 text-sm text-[var(--tk-mute)]">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((c, i) => (
          <li key={i} className="flex items-center gap-2">
            {i > 0 && <span className="opacity-60">/</span>}
            {c.href && i < items.length - 1 ? <Link href={c.href} className="hover:text-[var(--tk-head)]">{c.label}</Link> : <span aria-current="page" className="line-clamp-1 text-[var(--tk-head)]">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Logo({ site }: { site: SiteContext }) {
  if (site.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={site.logoUrl} alt={site.name} className="h-8 w-auto" />;
  }
  const words = site.name.trim().split(/\s+/);
  let a = words[0], b = words.slice(1).join(" ");
  if (!b) { const m = a.match(/^(.+?)([A-Z][a-z0-9]+)$/); if (m) { a = m[1]; b = m[2]; } }
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <defs><linearGradient id="tk-logo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--tk-grad-a)" /><stop offset="1" stopColor="var(--tk-grad-b)" /></linearGradient></defs>
        <path d="M4 22 11 8l5 10 5-10 7 14" fill="none" stroke="url(#tk-logo)" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M8 26h16" stroke="url(#tk-logo)" strokeWidth="2.6" strokeLinecap="round" opacity=".55" />
      </svg>
      <span className="text-lg tracking-tight text-[var(--tk-head)]"><span className="font-bold">{a}</span>{b && <span className="font-medium">{words.length > 1 ? " " : ""}{b}</span>}</span>
    </span>
  );
}

/** Dotted grid + soft blue glow used behind hero/listing headers. */
export function Glow({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`tk-glow pointer-events-none absolute inset-0 -z-10 ${className}`} />;
}

/* ---------------- category chips ---------------- */

export function CategoryChip({ cat, index, upper, colored }: { cat: { name: string; slug: string; count: number }; index: number; upper?: boolean; colored?: boolean }) {
  const v = catVisual(cat, index);
  return (
    <Link
      href={`/category/${cat.slug}`}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--tk-line)] bg-[var(--tk-chip)]/70 px-3.5 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--tk-link)]/50 ${upper ? "uppercase tracking-wide text-[var(--tk-head)]" : "text-[var(--tk-link)]"}`}
    >
      <v.Icon className="size-3.5" style={colored ? { color: v.color } : undefined} />
      {cat.name}
      <span className="rounded-full bg-[var(--tk-line)]/70 px-1.5 text-[10px] font-medium text-[var(--tk-mute)]">{cat.count}</span>
    </Link>
  );
}

/* ---------------- post card ---------------- */

export function PostCard({ post, site, priority }: { post: PostCardData; site: SiteContext; priority?: boolean }) {
  const cat = post.categories[0];
  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[var(--tk-line)] bg-[var(--tk-card)] transition duration-200 hover:-translate-y-0.5 hover:border-[var(--tk-link)]/40 hover:shadow-[0_18px_40px_-24px_var(--tk-link)]">
      <Link href={post.url} tabIndex={-1} className="block aspect-[3/2] overflow-hidden bg-[var(--tk-chip)]">
        {post.featuredImage ? (
          <Img img={post.featuredImage} priority={priority} sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 360px" className="size-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex size-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,var(--tk-accent-soft),transparent_60%)] p-6 text-center font-[family-name:var(--heading-font)] text-lg font-semibold text-[var(--tk-head)]">{post.title}</div>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--tk-link)]">
          {cat && <Link href={`/category/${cat.slug}`} className="rounded bg-[var(--tk-accent-soft)] px-1.5 py-0.5 font-bold uppercase tracking-wide hover:brightness-125">{cat.name}</Link>}
          {post.publishedAt && <span className="flex items-center gap-1"><Calendar className="size-3" />{shortDate(post.publishedAt, site)}</span>}
          <span className="flex items-center gap-1"><Clock className="size-3" />{post.readingMinutes} mnt baca</span>
        </div>
        <h2 className="mt-2.5 font-[family-name:var(--heading-font)] text-[17px] font-semibold leading-snug text-[var(--tk-head)]">
          <Link href={post.url} className="line-clamp-2 hover:text-[var(--tk-link)]">{post.title}</Link>
        </h2>
        {post.excerpt && <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-[var(--tk-mute)]">{post.excerpt}</p>}
        <div className="min-h-4 flex-1" />
        <div className="flex items-center justify-between gap-3 border-t border-[var(--tk-line)] pt-3 text-xs">
          <span className="flex items-center gap-1.5 truncate text-[var(--tk-mute)]"><User className="size-3.5 shrink-0" />{post.author?.name ?? site.name}</span>
          <Link href={post.url} className="flex shrink-0 items-center gap-1 font-semibold text-[var(--tk-link)] hover:underline">Baca selengkapnya <ArrowRight className="size-3" /></Link>
        </div>
      </div>
    </article>
  );
}

export function CardGrid({ posts, site }: { posts: PostCardData[]; site: SiteContext }) {
  if (!posts.length) return <p className="rounded-xl border border-dashed border-[var(--tk-line)] py-16 text-center text-[var(--tk-mute)]">Belum ada artikel di sini.</p>;
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{posts.map((p, i) => <PostCard key={p.id} post={p} site={site} priority={i < 3} />)}</div>;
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
  const box = "flex size-8 items-center justify-center rounded-lg border text-xs font-semibold transition-colors";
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
  site: SiteContext; crumbs?: Crumb[]; badge: string; title: React.ReactNode; description?: string | null; stats: React.ReactNode; chipsLabel: string; children?: React.ReactNode;
}) {
  const cats = site.directory.categories.filter((c) => c.count > 0 || site.directory.categories.length <= 6).slice(0, 6);
  return (
    <section className="relative isolate">
      <Glow className="[mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <Container className="pt-8">
        {crumbs && <Crumbs items={crumbs} />}
        <div className="grid items-end gap-8 border-b border-[var(--tk-line)] pb-8 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <Badge>{badge}</Badge>
            <h1 className="mt-4 font-[family-name:var(--heading-font)] text-3xl font-semibold tracking-tight text-[var(--tk-head)] sm:text-4xl">{title}</h1>
            {description && <p className="mt-3 max-w-2xl leading-relaxed text-[var(--tk-mute)]">{description}</p>}
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--tk-line)] bg-[var(--tk-chip)]/60 px-4 py-1.5 text-sm text-[var(--tk-text)]">{stats}</div>
            {children}
          </div>
          {cats.length > 0 && (
            <div className="md:max-w-md">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--tk-mute)]">{chipsLabel}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{cats.map((c, i) => <CategoryChip key={c.slug} cat={c} index={i} upper />)}</div>
            </div>
          )}
        </div>
      </Container>
    </section>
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

function pageIcon(label: string, url: string) {
  const k = `${label} ${url}`.toLowerCase();
  if (/tentang|about/.test(k)) return Info;
  if (/kontak|contact/.test(k)) return Mail;
  if (/peta|sitemap/.test(k)) return Network;
  if (/privasi|privacy|kebijakan/.test(k)) return ShieldCheck;
  if (/rss|feed/.test(k)) return Rss;
  return FileText;
}

function FooterHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.15em] text-[var(--tk-link)]">
      {children}
      <span className="mt-2 block h-0.5 w-5 rounded bg-[var(--tk-link)]" />
    </h3>
  );
}

export function Footer({ site }: { site: SiteContext }) {
  const { categories, recentPosts, owner } = site.directory;
  const year = new Date().getFullYear();
  return (
    <footer className="tk-footer relative mt-20 overflow-hidden">
      <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--tk-link)]/60 to-transparent" />
      <Container className="py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.8fr_0.8fr_1.45fr]">
          <div>
            <Link href="/"><Logo site={site} /></Link>
            {site.tagline && <p className="mt-4 max-w-xs text-sm leading-relaxed text-[var(--tk-mute)]">{site.tagline}</p>}
            {owner && (
              <Link href={`/author/${owner.username}`} className="mt-5 inline-flex items-center gap-2.5 rounded-full border border-[var(--tk-line)] bg-[var(--tk-chip)]/60 py-1.5 pl-1.5 pr-4 transition-colors hover:border-[var(--tk-link)]/50">
                {owner.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={owner.avatarUrl} alt="" className="size-8 rounded-full object-cover" />
                ) : (
                  <span className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-[var(--tk-grad-a)] to-[var(--tk-grad-b)] text-sm font-bold text-white">{owner.name.slice(0, 1)}</span>
                )}
                <span className="leading-tight"><span className="block text-[10px] text-[var(--tk-mute)]">Dikelola oleh</span><span className="text-sm font-semibold text-[var(--tk-head)]">{owner.name}</span></span>
              </Link>
            )}
            <p className="mb-3 mt-6 text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--tk-mute)]">Ikuti kami</p>
            <div className="flex gap-2">
              <a href="/feed.xml" aria-label="RSS" className="flex size-9 items-center justify-center rounded-full border border-[var(--tk-line)] text-amber-400 hover:border-amber-400/60"><Rss className="size-4" /></a>
              {site.social.map((s) => (
                <a key={s.network} href={s.url} target="_blank" rel="noopener noreferrer me" aria-label={s.network} className="flex size-9 items-center justify-center rounded-full border border-[var(--tk-line)] text-[var(--tk-link)] hover:border-[var(--tk-link)]/60"><SocialIcon network={s.network} /></a>
              ))}
            </div>
          </div>

          {categories.length > 0 && (
            <div>
              <FooterHeading>Kategori</FooterHeading>
              <ul className="space-y-2.5 text-sm">
                {categories.slice(0, 8).map((c, i) => {
                  const v = catVisual(c, i);
                  return (
                    <li key={c.slug}>
                      <Link href={`/category/${c.slug}`} className="flex items-center gap-2 text-[var(--tk-mute)] hover:text-[var(--tk-head)]">
                        <v.Icon className="size-3.5" />{c.name}
                        <span className="rounded-full bg-[var(--tk-line)]/70 px-1.5 text-[10px]">{c.count}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {site.footerMenu.length > 0 && (
            <div>
              <FooterHeading>Halaman</FooterHeading>
              <ul className="space-y-2.5 text-sm">
                {site.footerMenu.map((m) => {
                  const Icon = pageIcon(m.label, m.url);
                  return <li key={m.id}><Link href={m.url} target={m.openInNewTab ? "_blank" : undefined} className="flex items-center gap-2 text-[var(--tk-mute)] hover:text-[var(--tk-head)]"><Icon className="size-3.5" />{m.label}</Link></li>;
                })}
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
                      <span className="block h-11 w-16 shrink-0 overflow-hidden rounded-md border border-[var(--tk-line)] bg-[var(--tk-chip)]">
                        {p.featuredImage && <Img img={p.featuredImage} sizes="64px" className="size-full object-cover" />}
                      </span>
                      <span className="line-clamp-2 text-[13px] leading-snug text-[var(--tk-mute)] group-hover:text-[var(--tk-head)]">{p.title}</span>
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
            {site.config.showPoweredBy && <>{site.config.footerText ? " · " : ""}Dibuat dengan <span className="font-semibold text-[var(--tk-head)]">Modern CMS</span></>}
          </p>
        </div>
      </Container>
    </footer>
  );
}
