"use client";
/** Interactive parts of the "Tekno" theme: nav, search palette, table of contents. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, CornerDownLeft, FileText, Loader2, Menu, Search, X } from "lucide-react";
import type { MenuLink } from "../types";
import { catVisual } from "./visual";

type Cat = { name: string; slug: string; count: number };
const OPEN_EVENT = "tk:search-open";

/* ---------------- navigation ---------------- */

const isCategoryHub = (url: string) => /^\/(category|kategori)\/?$/.test(url);

function withCategoryChildren(items: MenuLink[], cats: Cat[]): MenuLink[] {
  return items.map((i) =>
    isCategoryHub(i.url) && i.children.length === 0
      ? { ...i, children: cats.map((c) => ({ id: c.slug, label: c.name, url: `/category/${c.slug}`, openInNewTab: false, children: [] })) }
      : i,
  );
}

function useActive() {
  const path = usePathname() || "/";
  return (url: string) => {
    if (!url.startsWith("/")) return false;
    if (url === "/") return path === "/";
    const clean = url.replace(/\/$/, "");
    return path === clean || path.startsWith(clean + "/");
  };
}

export function TkNav({ items, categories }: { items: MenuLink[]; categories: Cat[] }) {
  const active = useActive();
  const menu = useMemo(() => withCategoryChildren(items, categories), [items, categories]);
  return (
    <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigasi utama">
      {menu.map((i) => {
        const on = active(i.url) || i.children.some((c) => active(c.url));
        return (
          <div key={i.id} className="group relative">
            <Link
              href={i.url}
              target={i.openInNewTab ? "_blank" : undefined}
              aria-current={active(i.url) ? "page" : undefined}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${on ? "bg-[var(--tk-chip)] text-[var(--tk-head)]" : "text-[var(--tk-mute)] hover:text-[var(--tk-head)]"}`}
            >
              {i.label}
              {i.children.length > 0 && <ChevronDown className="size-4" strokeWidth={1.5} />}
            </Link>
            {i.children.length > 0 && (
              <div className="invisible absolute right-0 top-full z-50 pt-2 opacity-0 transition-[opacity,visibility] duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                <div className="min-w-56 rounded-xl border border-[var(--tk-line)] bg-[var(--tk-card)] p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
                  {i.children.map((c, idx) => {
                    const cat = categories.find((x) => `/category/${x.slug}` === c.url);
                    const v = cat ? catVisual(cat, idx) : null;
                    return (
                      <Link key={c.id} href={c.url} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[var(--tk-text)] hover:bg-[var(--tk-chip)] hover:text-[var(--tk-head)]">
                        {v && <v.Icon className="size-4 shrink-0 text-[var(--tk-mute)]" strokeWidth={1.5} />}
                        <span className="flex-1">{c.label}</span>
                        {cat && <span className="tk-meta">{cat.count}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function TkMobileNav({ items, categories }: { items: MenuLink[]; categories: Cat[] }) {
  const [open, setOpen] = useState(false);
  const active = useActive();
  const menu = useMemo(() => withCategoryChildren(items, categories), [items, categories]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  return (
    <div className="lg:hidden">
      <button onClick={() => setOpen(true)} className="flex size-10 items-center justify-center rounded-lg border border-[var(--tk-line)] text-[var(--tk-head)]" aria-label="Buka navigasi" aria-expanded={open}>
        <Menu className="size-4" />
      </button>
      {open && createPortal(
        <div className="tk-vars fixed inset-0 z-[60] overflow-y-auto bg-[var(--tk-bg)] px-5 py-5">
          <div className="mb-6 flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--tk-mute)]">Menu</span>
            <button onClick={() => setOpen(false)} className="flex size-10 items-center justify-center rounded-lg border border-[var(--tk-line)]" aria-label="Tutup navigasi"><X className="size-4" /></button>
          </div>
          <nav className="space-y-1">
            {menu.map((i) => (
              <div key={i.id}>
                <Link href={i.url} onClick={() => setOpen(false)} className={`block rounded-lg px-4 py-3 text-base font-medium ${active(i.url) ? "bg-[var(--tk-chip)] text-[var(--tk-head)]" : "text-[var(--tk-head)]"}`}>{i.label}</Link>
                {i.children.length > 0 && (
                  <div className="ml-4 border-l border-[var(--tk-line)] pl-3">
                    {i.children.map((c) => <Link key={c.id} href={c.url} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm text-[var(--tk-text)]">{c.label}</Link>)}
                  </div>
                )}
              </div>
            ))}
          </nav>
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ---------------- search palette ---------------- */

/** Any button that opens the palette (the palette itself lives in the header). */
export function SearchTrigger({ className, children, label = "Cari artikel" }: { className?: string; children: React.ReactNode; label?: string }) {
  return (
    <button type="button" aria-label={label} className={className} onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      {children}
    </button>
  );
}

type Result = {
  title: string;
  url: string;
  excerpt: string | null;
  category: { name: string; slug: string } | null;
  publishedAt: string | null;
  readingMinutes: number;
  thumb: string | null;
};

const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Wraps every occurrence of the search words in <mark>. */
function Marked({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/\s+/).filter((w) => w.length > 1).map(escapeRe);
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.join("|")})`, "gi");
  return <>{text.split(re).map((part, i) => (i % 2 ? <mark key={i} className="rounded-[3px] bg-amber-500/30 px-0.5 text-inherit">{part}</mark> : part))}</>;
}

const resultDate = (d: string | null) => (d ? format(new Date(d), "d MMM yyyy", { locale: localeId }) : "");

export function SearchPalette({ categories }: { categories: Cat[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [isMac, setIsMac] = useState(true);

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${idx}"]`)?.scrollIntoView({ block: "nearest" });
  }, [idx]);

  const show = useCallback(() => { setOpen(true); requestAnimationFrame(() => inputRef.current?.focus()); }, []);
  const close = useCallback(() => { setOpen(false); setQ(""); setResults([]); setIdx(0); }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- platform is only known in the browser
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); show(); }
      if (e.key === "/" && !/input|textarea|select/i.test((e.target as HTMLElement).tagName) && !(e.target as HTMLElement).isContentEditable) { e.preventDefault(); show(); }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_EVENT, show); };
  }, [show]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const j = (await r.json()) as { results: Result[]; total?: number };
        setResults(j.results);
        setTotal(j.total ?? j.results.length);
        setIdx(0);
      } catch { /* aborted */ } finally { setLoading(false); }
    }, 180);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  const searching = q.trim().length >= 2;
  const go = (url: string) => { close(); router.push(url); };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") close();
    if (!searching) return;
    const max = results.length; // last row = "see all"
    if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(max, i + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    if (e.key === "Enter") { e.preventDefault(); go(idx < results.length ? results[idx].url : `/search?q=${encodeURIComponent(q.trim())}`); }
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--tk-line)] pl-3 pr-1.5 text-sm text-[var(--tk-mute)] transition-colors hover:bg-[var(--tk-chip)] md:flex"
      >
        <Search className="size-4" />
        <span className="pr-3">Cari artikel</span>
        <kbd className="rounded-md border border-[var(--tk-line)] px-1.5 py-0.5 font-sans text-[10px] text-[var(--tk-mute)]">{isMac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <button type="button" onClick={show} className="flex size-10 items-center justify-center rounded-lg border border-[var(--tk-line)] text-[var(--tk-head)] md:hidden" aria-label="Cari artikel">
        <Search className="size-4" />
      </button>

      {open && createPortal(
        <div className="tk-vars fixed inset-0 z-[70] flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div role="dialog" aria-modal="true" aria-label="Pencarian artikel" className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--tk-line)] bg-[var(--tk-card)] shadow-[0_8px_24px_rgba(0,0,0,0.24)]">
            <div className="flex items-center gap-3 border-b border-[var(--tk-line)] px-4">
              <Search className="size-4 shrink-0 text-[var(--tk-mute)]" />
              <input
                ref={inputRef}
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Cari artikel"
                aria-label="Kata kunci"
                className="h-14 flex-1 bg-transparent text-[15px] text-[var(--tk-head)] outline-none placeholder:text-[var(--tk-mute)]"
              />
              {loading ? <Loader2 className="size-4 animate-spin text-[var(--tk-mute)]" /> : <kbd onClick={close} className="cursor-pointer rounded-md border border-[var(--tk-line)] px-1.5 py-0.5 text-[10px] text-[var(--tk-mute)]">Esc</kbd>}
            </div>

            <div className="tk-toc max-h-[60vh] overflow-y-auto p-2.5 sm:p-3">
              {!searching && (
                <>
                  <p className="mb-3 text-[13px] font-medium text-[var(--tk-mute)]">Telusuri kategori</p>
                  <div className="flex flex-wrap gap-2">
                    {categories.map((c, i) => {
                      const v = catVisual(c, i);
                      return (
                        <Link key={c.slug} href={`/category/${c.slug}`} onClick={close} className="flex h-9 items-center gap-2 rounded-lg border border-[var(--tk-line)] px-3 text-sm text-[var(--tk-head)] transition-colors hover:bg-[var(--tk-chip)]">
                          <v.Icon className="size-4 text-[var(--tk-mute)]" strokeWidth={1.5} />
                          {c.name}
                        </Link>
                      );
                    })}
                  </div>
                </>
              )}
              {searching && !loading && results.length === 0 && <p className="py-8 text-center text-sm text-[var(--tk-mute)]">Tidak ada artikel untuk “{q.trim()}”.</p>}
              {searching && results.length > 0 && (
                <ul ref={listRef} className="space-y-1" role="listbox">
                  {results.map((r, i) => {
                    const on = i === idx;
                    return (
                      <li key={r.url} role="option" aria-selected={on} data-idx={i}>
                        <Link href={r.url} onClick={close} onMouseEnter={() => setIdx(i)} className={`flex items-start gap-3.5 rounded-xl p-3 transition-colors ${on ? "bg-[var(--tk-chip)]" : ""}`}>
                          <span className="block aspect-video w-20 shrink-0 overflow-hidden rounded-md bg-[var(--tk-line)]">
                            {r.thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={r.thumb} alt="" loading="lazy" className="size-full object-cover" />
                            ) : (
                              <span className="flex size-full items-center justify-center"><FileText className="size-4 text-[var(--tk-mute)]" /></span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-[15px] font-medium leading-snug text-[var(--tk-head)]"><Marked text={r.title} query={q} /></span>
                            {r.excerpt && <span className="mt-1 line-clamp-1 text-xs text-[var(--tk-mute)]"><Marked text={r.excerpt} query={q} /></span>}
                            <span className="tk-meta mt-1 block">
                              {[r.category?.name, resultDate(r.publishedAt), `${r.readingMinutes} menit`].filter(Boolean).join(" / ")}
                            </span>
                          </span>
                          {on && <CornerDownLeft className="mt-8 size-3.5 shrink-0 text-[var(--tk-link)]" aria-hidden />}
                        </Link>
                      </li>
                    );
                  })}
                  <li role="option" aria-selected={idx === results.length} data-idx={results.length}>
                    <Link href={`/search?q=${encodeURIComponent(q.trim())}`} onClick={close} onMouseEnter={() => setIdx(results.length)} className={`block rounded-xl px-3 py-2.5 text-sm font-medium text-[var(--tk-link)] ${idx === results.length ? "bg-[var(--tk-chip)]" : ""}`}>
                      Lihat semua {total} hasil untuk “{q.trim()}” →
                    </Link>
                  </li>
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--tk-line)] px-4 py-2.5 text-xs text-[var(--tk-mute)]">
              <span className="flex items-center gap-3">
                <span className="flex items-center gap-1"><kbd className="rounded border border-[var(--tk-line)] px-1">↑</kbd><kbd className="rounded border border-[var(--tk-line)] px-1">↓</kbd> navigasi</span>
                <span className="flex items-center gap-1"><kbd className="rounded border border-[var(--tk-line)] px-1"><CornerDownLeft className="inline size-2.5" /></kbd> buka</span>
              </span>
              <span>{searching && results.length > 0 ? `${total > results.length ? `${results.length}+` : total} hasil` : "Pencarian artikel"}</span>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/* ---------------- table of contents ---------------- */

export function Toc({ items }: { items: { id: string; text: string; level: number }[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -70% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-id="${CSS.escape(active)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <nav aria-label="Daftar isi" className="tk-toc sticky top-20 max-h-[calc(100vh-6.5rem)] overflow-y-auto pr-3">
      <p className="mb-3 text-[13px] font-medium text-[var(--tk-mute)]">Daftar isi</p>
      <ol ref={listRef} className="space-y-0.5 border-l border-[var(--tk-line)] text-[13px] leading-snug">
        {items.map((i) => (
          <li key={i.id} data-id={i.id}>
            <a
              href={`#${i.id}`}
              className={`-ml-px block border-l py-1.5 transition-colors ${i.level === 3 ? "pl-7" : "pl-4"} ${active === i.id ? "border-[var(--tk-link)] text-[var(--tk-head)]" : "border-transparent text-[var(--tk-mute)] hover:text-[var(--tk-head)]"}`}
            >
              {i.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
