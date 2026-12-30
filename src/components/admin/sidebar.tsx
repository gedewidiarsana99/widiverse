"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3, Blocks, DatabaseBackup, FileText, Globe, History, Image, Inbox, Languages, Layers, LayoutDashboard, Mail, LayoutGrid, Menu, MessageSquare, Palette, Puzzle, Search, Settings, Shapes,
  ChevronDown, SlidersHorizontal, StickyNote, Users, Webhook, X, ExternalLink, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavGroup } from "./nav-config";
import { adminUrl } from "@/lib/admin-path";

const ICONS: Record<string, LucideIcon> = {
  BarChart3, Blocks, DatabaseBackup, FileText, Globe, History, Image, Inbox, Languages, Layers, LayoutDashboard, Mail, LayoutGrid, Menu, MessageSquare, Palette, Puzzle, Search, Settings, Shapes, SlidersHorizontal, StickyNote, Users, Webhook,
};

export function AdminSidebar({ nav, siteName, pendingComments, newMessages = 0 }: { nav: NavGroup[]; siteName: string; pendingComments: number; newMessages?: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Folded groups the user opened or closed; otherwise one opens when its page is shown.
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const isActive = (href: string) => (href === adminUrl("/admin") ? pathname === adminUrl("/admin") : pathname === href || pathname.startsWith(href + "/"));

  const content = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2.5 border-b px-4">
        <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">M</div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{siteName}</p>
        </div>
        <Link href="/" target="_blank" className="rounded-md p-1 text-muted-foreground hover:bg-muted" title="Lihat situs">
          <ExternalLink className="size-4" />
        </Link>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {nav.map((group, gi) => {
          const label = group.label ?? "";
          const shown = !group.folded || (folds[label] ?? group.items.some((i) => isActive(i.href)));
          const heading = "px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80";
          return (
          <div key={gi}>
            {group.folded ? (
              <button type="button" aria-expanded={shown} onClick={() => setFolds({ ...folds, [label]: !shown })} className={cn(heading, "mb-1 flex w-full items-center justify-between rounded-md py-1.5 hover:bg-muted hover:text-foreground")}>
                {label} <ChevronDown className={cn("size-3.5 transition-transform", !shown && "-rotate-90")} />
              </button>
            ) : label && <p className={cn(heading, "mb-1.5")}>{label}</p>}
            {shown && <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon] ?? FileText;
                const active = isActive(item.href) || item.children?.some((c) => isActive(c.href));
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors",
                        active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <Icon className="size-4" />
                      <span className="flex-1">{item.label}</span>
                      {item.href === adminUrl("/admin/comments") && pendingComments > 0 && (
                        <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{pendingComments}</span>
                      )}
                      {item.href === adminUrl("/admin/messages") && newMessages > 0 && (
                        <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{newMessages}</span>
                      )}
                    </Link>
                    {item.children && active && (
                      <ul className="ml-6 mt-0.5 space-y-0.5 border-l pl-2">
                        {item.children.map((c) => (
                          <li key={c.href}>
                            <Link
                              href={c.href}
                              onClick={() => setOpen(false)}
                              className={cn("block rounded-md px-2 py-1 text-[13px]", pathname === c.href ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
                            >
                              {c.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>}
          </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      <button className="fixed left-3 top-3 z-40 rounded-lg border bg-background p-1.5 lg:hidden" onClick={() => setOpen(true)} aria-label="Buka menu">
        <Menu className="size-5" />
      </button>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r bg-surface lg:block">{content}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r bg-surface shadow-xl">
            <button className="absolute right-2 top-3 rounded-md p-1" onClick={() => setOpen(false)} aria-label="Tutup menu">
              <X className="size-5" />
            </button>
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
