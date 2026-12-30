"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { FeaturedImageBox, Panel, SeoPanel, toLocalInput, type ImageRef, type SeoValue } from "@/components/admin/editor-panels";
import { MediaPicker } from "@/components/admin/media-picker";
import { StatusBadge } from "@/components/admin/status-badge";
import { SaveIndicator, confirmUnpublish, snapshot, titleEnter, useUnsavedWarning } from "@/components/admin/use-unsaved";
import { EDITOR_FORM, EditorAside, EditorBar, useSaveShortcut } from "@/components/admin/editor-shell";
import { adminUrl } from "@/lib/admin-path";
import { slugify, stripHtml, truncate } from "@/lib/utils";
import { saveEntryAction } from "@/modules/entries/actions";
import type { ContentFieldDef } from "@/db/schema";

type Value = { id?: string; title: string; slug: string; content: string; excerpt: string; status: "draft" | "published" | "private"; publishedAt: string | null; fields: Record<string, unknown>; seo: SeoValue };

function ImageField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-2">
      {value ? (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="" className="h-20 w-28 rounded-md border object-cover" />
          <button type="button" onClick={() => onChange("")} className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white" aria-label="Hapus gambar"><X className="size-3.5" /></button>
        </div>
      ) : null}
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}><ImagePlus /> {value ? "Ganti" : "Pilih gambar"}</Button>
      <MediaPicker open={open} onOpenChange={setOpen} onSelect={(m) => { onChange(m.url); setOpen(false); }} />
    </div>
  );
}

function FieldInput({ def, value, onChange }: { def: ContentFieldDef; value: unknown; onChange: (v: unknown) => void }) {
  const str = value === undefined || value === null ? "" : String(value);
  switch (def.type) {
    case "textarea": return <Textarea rows={4} value={str} onChange={(e) => onChange(e.target.value)} />;
    case "number": return <Input type="number" step="any" value={str} onChange={(e) => onChange(e.target.value)} />;
    case "date": return <Input type="date" value={str} onChange={(e) => onChange(e.target.value)} />;
    case "url": return <Input type="url" value={str} onChange={(e) => onChange(e.target.value)} placeholder="https://" />;
    case "email": return <Input type="email" value={str} onChange={(e) => onChange(e.target.value)} />;
    case "image": return <ImageField value={str} onChange={onChange} />;
    case "boolean": return <label className="flex items-center gap-2 text-sm"><Checkbox checked={value === true} onChange={(e) => onChange(e.target.checked)} /> Ya</label>;
    case "select": return (
      <Select value={str} onChange={(e) => onChange(e.target.value)}>
        <option value="">— Pilih —</option>
        {(def.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
      </Select>
    );
    default: return <Input value={str} onChange={(e) => onChange(e.target.value)} maxLength={500} />;
  }
}

const snap = (v: Value, featured: ImageRef) => snapshot({ ...v, id: null }, featured?.id);

export function EntryEditor({ type, initial, image, siteUrl }: { type: { id: string; key: string; name: string; singular: string; fields: ContentFieldDef[] }; initial: Value | null; image: ImageRef; siteUrl: string }) {
  const router = useRouter();
  const [v, setV] = useState<Value>(initial ?? { title: "", slug: "", content: "", excerpt: "", status: "draft", publishedAt: null, fields: {}, seo: { title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false } });
  const [featured, setFeatured] = useState<ImageRef>(image);
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [savedStatus, setSavedStatus] = useState(initial ? (initial.publishedAt && new Date(initial.publishedAt) > new Date() && initial.status === "published" ? "scheduled" : initial.status) : "draft");
  const [panel, setPanel] = useState(false);
  const [pending, start] = useTransition();
  const [savedSnap, setSavedSnap] = useState(() => snap(v, image));
  const dirty = snap(v, featured) !== savedSnap;
  useUnsavedWarning(dirty);
  const live = savedStatus === "published" || savedStatus === "scheduled";

  const save = (status: Value["status"]) => {
    if (status === "draft" && live && !confirmUnpublish(type.singular)) return;
    start(async () => {
      const r = await saveEntryAction({ ...v, status, typeId: type.id, featuredImageId: featured?.id ?? null });
      if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast.error(r.error); return; }
      setErrors({});
      toast.success(r.message);
      setV((x) => ({ ...x, id: r.data!.id, slug: x.slug === v.slug ? r.data!.slug : x.slug, status }));
      setSavedSnap(snap({ ...v, slug: r.data!.slug, status }, featured));
      setSavedStatus(r.message?.includes("dijadwalkan") ? "scheduled" : status);
      if (!v.id) router.replace(adminUrl(`/admin/entries/${type.key}/${r.data!.id}`));
      router.refresh();
    });
  };
  // A live entry follows the chosen status; a draft is published.
  const target: Value["status"] = v.status === "private" ? "private" : live && v.status === "draft" ? "draft" : "published";
  // Ctrl+S never publishes: a draft stays a draft, a live entry is updated.
  useSaveShortcut(() => { if (!pending) save(live || savedStatus === "private" ? target : "draft"); });
  const isFuture = v.publishedAt ? new Date(v.publishedAt) > new Date() : false;
  const url = `${siteUrl}/${type.key}/${v.slug || slugify(v.title) || "…"}`;

  return (
    <form onSubmit={(e) => e.preventDefault()} className={EDITOR_FORM}>
      <EditorBar
        back={adminUrl(`/admin/entries/${type.key}`)} backLabel={type.name} preview={v.id ? `/preview/entry/${v.id}` : undefined}
        info={<><span className="max-sm:hidden"><StatusBadge status={savedStatus} /></span><SaveIndicator isNew={!v.id} dirty={dirty} saving={pending} /></>}
        panelOpen={panel} onPanel={() => setPanel(!panel)}
      >
        <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={pending} onClick={() => save("draft")}>{live ? "Jadikan Draf" : "Simpan Draf"}</Button>
        <Button type="button" size="sm" className="min-w-0 shrink" disabled={pending} onClick={() => save(target)}>{pending && <Loader2 className="animate-spin" />}<span className="truncate">{target === "private" ? "Simpan privat" : target === "draft" ? "Jadikan Draf" : isFuture ? "Jadwalkan" : live ? "Perbarui" : "Terbitkan"}</span></Button>
      </EditorBar>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div>
            <input value={v.title} onKeyDown={titleEnter} onChange={(e) => { const title = e.target.value; setV((x) => ({ ...x, title, slug: slugTouched ? x.slug : slugify(title) })); }} placeholder={`Judul ${type.singular.toLowerCase()}`} className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/50" aria-label="Judul" />
            {errors.title && <p className="text-xs text-destructive">{errors.title[0]}</p>}
            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <span className="shrink-0">Alamat: {siteUrl}/{type.key}/</span>
              <input value={v.slug} onChange={(e) => { setSlugTouched(true); setV({ ...v, slug: e.target.value }); }} className="min-w-0 flex-1 rounded border-0 bg-muted px-1.5 py-0.5 font-mono text-xs outline-none focus:ring-1 focus:ring-ring" aria-label="Slug" />
            </div>
          </div>

          {type.fields.length > 0 && (
            <Panel title={`Detail ${type.singular}`}>
              <div className="grid gap-4 sm:grid-cols-2">
                {type.fields.map((f) => (
                  <div key={f.key} className={f.type === "textarea" || f.type === "image" ? "sm:col-span-2" : undefined}>
                    <Field label={f.required ? `${f.label} *` : f.label} hint={f.help || undefined} error={errors[`fields.${f.key}`]?.[0]}>
                      <FieldInput def={f} value={v.fields[f.key]} onChange={(val) => setV((x) => ({ ...x, fields: { ...x.fields, [f.key]: val } }))} />
                    </Field>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <RichTextEditor value={v.content} onChange={(content) => setV((x) => ({ ...x, content }))} />
          <Panel title="Ringkasan">
            <Textarea rows={3} value={v.excerpt} onChange={(e) => setV({ ...v, excerpt: e.target.value })} placeholder={truncate(stripHtml(v.content), 200) || "Tampil di halaman daftar"} />
          </Panel>
          <Panel title="SEO" defaultOpen={false}>
            <SeoPanel value={v.seo} onChange={(seo) => setV({ ...v, seo })} fallbackTitle={v.title} fallbackDescription={v.excerpt || truncate(stripHtml(v.content), 160)} url={url} />
          </Panel>
        </div>

        <EditorAside open={panel} onClose={() => setPanel(false)}>
          <Panel title="Publikasi">
            <Field label="Status">
              <Select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as Value["status"] })}>
                <option value="draft">Draf</option>
                <option value="published">Terbit</option>
                <option value="private">Privat</option>
              </Select>
            </Field>
            <Field label="Tanggal terbit" hint="Isi tanggal mendatang untuk menjadwalkan">
              <Input type="datetime-local" value={v.publishedAt ? toLocalInput(v.publishedAt) : ""} onChange={(e) => setV({ ...v, publishedAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
            </Field>
          </Panel>
          <Panel title="Gambar unggulan">
            <FeaturedImageBox value={featured} onChange={setFeatured} editAlt />
          </Panel>
        </EditorAside>
      </div>
    </form>
  );
}
