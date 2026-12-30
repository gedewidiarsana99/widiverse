"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown, History, ImagePlus, X } from "lucide-react";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/input";
import { MediaPicker } from "./media-picker";
import { setMediaAltAction } from "@/modules/media/actions";

export function Panel({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-xl border bg-background">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold">
        {title}
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !open && "-rotate-90")} />
      </button>
      {open && <div className="space-y-3 border-t px-4 py-4">{children}</div>}
    </section>
  );
}

export type ImageRef = { id: string; url: string; alt: string | null } | null;

/** Alt text of the chosen image. It belongs to the media file, so it is saved at once. */
function AltText({ image, onSaved }: { image: NonNullable<ImageRef>; onSaved: (alt: string) => void }) {
  const [alt, setAlt] = useState(image.alt ?? "");
  const [pending, start] = useTransition();
  const changed = alt.trim() !== (image.alt ?? "").trim();
  const save = () => {
    if (!changed || pending) return;
    start(async () => {
      const r = await setMediaAltAction(image.id, alt);
      if (r.ok) { toast.success(r.message); onSaved(alt.trim()); } else toast.error(r.error);
    });
  };
  return (
    <Field label="Teks alt" hint="Jelaskan isi gambar, untuk Google dan pembaca layar.">
      <div className="flex gap-2">
        <Input value={alt} maxLength={300} aria-label="Teks alt gambar unggulan" onChange={(e) => setAlt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }} />
        {changed && <Button type="button" variant="outline" onClick={save} disabled={pending}>Simpan</Button>}
      </div>
    </Field>
  );
}

export function FeaturedImageBox({ value, onChange, label = "Gambar unggulan", editAlt = false }: { value: ImageRef; onChange: (v: ImageRef) => void; label?: string; editAlt?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      {value ? (
        <div className="relative overflow-hidden rounded-lg border">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.url} alt={value.alt ?? ""} className="aspect-video w-full object-cover" />
          <button type="button" onClick={() => onChange(null)} className="absolute right-2 top-2 rounded-md bg-black/60 p-1 text-white" aria-label="Hapus gambar">
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-sm text-muted-foreground hover:bg-muted">
          <ImagePlus className="size-5" /> Pilih {label.toLowerCase()}
        </button>
      )}
      {value && <Button type="button" size="sm" variant="outline" className="w-full" onClick={() => setOpen(true)}>Ganti gambar</Button>}
      {value && editAlt && <AltText key={value.id} image={value} onSaved={(alt) => onChange({ ...value, alt })} />}
      <MediaPicker open={open} onOpenChange={setOpen} onSelect={(m) => onChange({ id: m.id, url: m.url, alt: m.alt })} />
    </div>
  );
}

export type SeoValue = { title: string; description: string; canonical: string; ogImage: string; noindex: boolean; nofollow: boolean; noAds?: boolean };

export function SeoPanel({ value, onChange, fallbackTitle, fallbackDescription, url, errors }: { value: SeoValue; onChange: (v: SeoValue) => void; fallbackTitle: string; fallbackDescription: string; url: string; errors?: Record<string, string[] | undefined> }) {
  const set = <K extends keyof SeoValue>(k: K, v: SeoValue[K]) => onChange({ ...value, [k]: v });
  const title = value.title || fallbackTitle || "Judul halaman";
  const desc = value.description || fallbackDescription || "Deskripsi meta akan muncul di sini.";
  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-surface p-3">
        <p className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">Pratinjau Google</p>
        <p className="truncate text-xs text-emerald-700 dark:text-emerald-400">{url}</p>
        <p className="truncate text-[15px] text-blue-700 dark:text-blue-400">{title.slice(0, 65)}</p>
        <p className="line-clamp-2 text-xs text-muted-foreground">{desc.slice(0, 160)}</p>
      </div>
      <Field label={`Judul SEO (${value.title.length}/60)`}>
        <Input value={value.title} onChange={(e) => set("title", e.target.value)} placeholder={fallbackTitle} />
      </Field>
      <Field label={`Meta description (${value.description.length}/160)`}>
        <Textarea rows={3} value={value.description} onChange={(e) => set("description", e.target.value)} placeholder={fallbackDescription} />
      </Field>
      <Field label="Canonical URL" error={errors?.["seo.canonical"]?.[0]}>
        <Input value={value.canonical} onChange={(e) => set("canonical", e.target.value)} placeholder="https://…" />
      </Field>
      <Field label="Gambar Open Graph (URL)" hint="Kosongkan untuk memakai gambar unggulan">
        <Input value={value.ogImage} onChange={(e) => set("ogImage", e.target.value)} placeholder="https://…" />
      </Field>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={value.noindex} onChange={(e) => set("noindex", e.target.checked)} /> Noindex (jangan diindeks)</label>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={!!value.noAds} onChange={(e) => set("noAds", e.target.checked)} /> Matikan iklan di halaman ini</label>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={value.nofollow} onChange={(e) => set("nofollow", e.target.checked)} /> Nofollow</label>
    </div>
  );
}

export function RevisionsList({ revisions, onRestore }: { revisions: { id: string; title: string; createdAt: Date; isAutosave: boolean; authorName: string | null }[]; onRestore: (id: string) => void }) {
  if (!revisions.length) return <p className="text-sm text-muted-foreground">Belum ada revisi.</p>;
  return (
    <ul className="max-h-64 space-y-2 overflow-y-auto">
      {revisions.map((r) => (
        <li key={r.id} className="flex items-start gap-2 text-xs">
          <History className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{r.isAutosave ? "Autosave" : r.title}</p>
            <p className="text-muted-foreground">{format(new Date(r.createdAt), "d MMM yyyy HH:mm", { locale: localeId })} · {r.authorName ?? "—"}</p>
          </div>
          <button type="button" className="text-primary hover:underline" onClick={() => onRestore(r.id)}>Pulihkan</button>
        </li>
      ))}
    </ul>
  );
}

/** Converts a Date to the value format of <input type="datetime-local"> in local time. */
export function toLocalInput(d: Date | string | null | undefined) {
  if (!d) return "";
  const date = new Date(d);
  const off = date.getTimezoneOffset();
  return new Date(date.getTime() - off * 60000).toISOString().slice(0, 16);
}
