"use client";
/** Frame of the post, page and entry editors: the action bar that stays in view and the settings panel. */
import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, PanelRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Put on the <form>: tells the text toolbar to stop below the action bar instead of behind it. */
export const EDITOR_FORM = "space-y-4 [--editor-top:6.5rem]";

export function EditorBar({ back, backLabel, info, preview, panelOpen, onPanel, children }: { back: string; backLabel: string; info: React.ReactNode; preview?: string; panelOpen: boolean; onPanel: () => void; children: React.ReactNode }) {
  return (
    <div className="sticky top-14 z-20 -mx-4 -mt-6 flex h-12 items-center gap-1.5 border-b bg-background/95 px-4 backdrop-blur sm:-mx-6 sm:gap-2 sm:px-6 lg:-mx-8 lg:px-8">
      <Button asChild variant="ghost" size="sm" className="max-sm:px-2"><Link href={back} aria-label={`Kembali ke ${backLabel}`}><ArrowLeft /> <span className="max-md:hidden">{backLabel}</span></Link></Button>
      {info}
      <div className="flex-1" />
      {preview && <Button asChild variant="outline" size="sm" className="max-sm:px-2"><Link href={preview} target="_blank" aria-label="Pratinjau" title="Pratinjau"><Eye /> <span className="max-md:hidden">Pratinjau</span></Link></Button>}
      {children}
      <Button type="button" variant={panelOpen ? "secondary" : "outline"} size="sm" className="max-sm:px-2 xl:hidden" aria-expanded={panelOpen} aria-label="Pengaturan" title="Kategori, gambar unggulan, jadwal, dan lainnya" onClick={onPanel}>
        <PanelRight /> <span className="max-md:hidden">Pengaturan</span>
      </Button>
    </div>
  );
}

/** A column beside the text on wide screens; a drawer opened from the bar on smaller ones. */
export function EditorAside({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <aside className={cn(
      "space-y-4 max-xl:fixed max-xl:bottom-0 max-xl:right-0 max-xl:top-[6.5rem] max-xl:z-20 max-xl:w-full max-xl:overflow-y-auto max-xl:overscroll-contain max-xl:border-l max-xl:bg-surface max-xl:p-4 max-xl:shadow-xl sm:max-xl:w-[22rem]",
      !open && "max-xl:hidden",
    )}>
      <div className="flex items-center justify-between xl:hidden">
        <p className="text-sm font-semibold">Pengaturan</p>
        <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Tutup pengaturan"><X /></Button>
      </div>
      {children}
    </aside>
  );
}

/** Ctrl+S / Cmd+S saves instead of opening the browser's "save page" window. */
export function useSaveShortcut(save: () => void) {
  const latest = useRef(save);
  useEffect(() => { latest.current = save; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "s") return;
      e.preventDefault();
      if (!e.repeat && !document.querySelector("[role=dialog]")) latest.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
}
