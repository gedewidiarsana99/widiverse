"use client";
import { useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Menu, Moon, Search, Sun, X, ChevronDown } from "lucide-react";
import type { MenuLink } from "../types";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="rounded-full p-2 text-[var(--t-muted)] hover:bg-[var(--t-soft)]" aria-label="Ganti mode gelap/terang">
      <Sun className="hidden size-4 dark:block" />
      <Moon className="size-4 dark:hidden" />
    </button>
  );
}

export function MobileNav({ items, showSearch }: { items: MenuLink[]; showSearch: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <button onClick={() => setOpen(true)} className="rounded-md p-2" aria-label="Buka navigasi" aria-expanded={open}><Menu className="size-5" /></button>
      {open && (
        <div className="fixed inset-0 z-50 bg-[var(--background)] p-6">
          <div className="mb-6 flex justify-end"><button onClick={() => setOpen(false)} aria-label="Tutup navigasi"><X className="size-6" /></button></div>
          {showSearch && (
            <form action="/search" className="mb-6 flex items-center gap-2 rounded-lg border px-3">
              <Search className="size-4 opacity-60" /><input name="q" placeholder="Cari artikel…" className="h-11 flex-1 bg-transparent outline-none" />
            </form>
          )}
          <nav className="space-y-1 text-lg">
            {items.map((i) => (
              <div key={i.id}>
                <Link href={i.url} onClick={() => setOpen(false)} target={i.openInNewTab ? "_blank" : undefined} className="block rounded-lg px-2 py-2 font-medium hover:bg-[var(--t-soft)]">{i.label}</Link>
                {i.children.map((c) => <Link key={c.id} href={c.url} onClick={() => setOpen(false)} className="block rounded-lg px-6 py-1.5 text-base text-[var(--t-muted)]">{c.label}</Link>)}
              </div>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}

export function DesktopNav({ items }: { items: MenuLink[] }) {
  return (
    <nav className="hidden items-center gap-1 md:flex" aria-label="Navigasi utama">
      {items.map((i) => (
        <div key={i.id} className="group relative">
          <Link href={i.url} target={i.openInNewTab ? "_blank" : undefined} className="flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-[var(--t-muted)] transition-colors hover:text-[var(--foreground)]">
            {i.label}{i.children.length > 0 && <ChevronDown className="size-3.5" />}
          </Link>
          {i.children.length > 0 && (
            <div className="invisible absolute left-0 top-full z-40 min-w-48 rounded-lg border bg-[var(--background)] p-1 opacity-0 shadow-lg transition group-hover:visible group-hover:opacity-100">
              {i.children.map((c) => <Link key={c.id} href={c.url} className="block rounded-md px-3 py-2 text-sm hover:bg-[var(--t-soft)]">{c.label}</Link>)}
            </div>
          )}
        </div>
      ))}
    </nav>
  );
}

/** Sends one page-view beacon per page load (counts views/visitors). */
export function ViewTracker({ postId }: { postId?: string }) {
  if (typeof window !== "undefined") {
    const key = `v:${location.pathname}`;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      const utm = new URLSearchParams(location.search).get("utm_source");
      navigator.sendBeacon?.("/api/track", JSON.stringify({ postId: postId ?? null, path: location.pathname, ref: document.referrer || null, utm }));
    }
  }
  return null;
}
