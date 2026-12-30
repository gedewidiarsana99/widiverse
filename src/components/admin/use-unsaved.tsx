"use client";
/** Unsaved-change tracking shared by the post, page and entry editors. */
import { useEffect } from "react";
import { CloudCheck, CloudUpload, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Empty values are dropped: a field reads as undefined, null or "" depending on whether its panel was opened yet. */
function normalise(v: unknown): unknown {
  if (v === undefined || v === null || v === "" || v === false) return undefined;
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.length ? v.map(normalise) : undefined;
  if (typeof v === "object") {
    const o = Object.entries(v).map(([k, x]) => [k, normalise(x)] as const).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
    return o.length ? Object.fromEntries(o) : undefined;
  }
  return v;
}

/** Comparable text of everything the editor would save. */
export function snapshot(...parts: unknown[]): string {
  return JSON.stringify(parts.map(normalise));
}

const LEAVE = "Perubahan belum disimpan dan akan hilang. Tetap tinggalkan halaman ini?";

/** Warns before a reload, a closed tab or a click on an in-app link drops unsaved work. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    // In-app links never fire beforeunload, so they are caught before Next.js sees the click.
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.isContentEditable || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (a.pathname === location.pathname && a.search === location.search) return;
      if (confirm(LEAVE)) return window.removeEventListener("beforeunload", unload);
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
}

/** Asks before a public article, page or entry is taken off the site. */
export function confirmUnpublish(kind: string) {
  return confirm(`${kind} ini sedang tampil di situs (atau sudah dijadwalkan).\n\nDengan status baru ini, pengunjung tidak bisa membukanya lagi dan alamatnya menjadi 404. Lanjutkan?`);
}

/** Enter in the title moves on to the text instead of submitting the form. */
export function titleEnter(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
  e.preventDefault();
  e.currentTarget.form?.querySelector<HTMLElement>(".ProseMirror")?.focus();
}

export function SaveIndicator({ isNew, dirty, saving, backedUp }: { isNew: boolean; dirty: boolean; saving?: boolean; backedUp?: boolean }) {
  const [icon, text] = saving ? [<Loader2 key="i" className="size-3.5 shrink-0 animate-spin" />, "Menyimpan…"]
    : dirty ? [<CloudUpload key="i" className="size-3.5 shrink-0" />, backedUp ? "Belum diperbarui (cadangan tersimpan di Revisi)" : "Perubahan belum disimpan"]
    : isNew ? [<CloudUpload key="i" className="size-3.5 shrink-0" />, "Belum disimpan"]
    : [<CloudCheck key="i" className="size-3.5 shrink-0" />, "Tersimpan"];
  return (
    <span className={cn("flex min-w-0 items-center gap-1 text-xs", dirty ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")} role="status" title={text}>
      {icon} <span className="truncate max-sm:sr-only">{text}</span>
    </span>
  );
}
