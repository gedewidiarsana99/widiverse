"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { FeaturedImageBox, Panel, RevisionsList, SeoPanel, toLocalInput, type ImageRef } from "@/components/admin/editor-panels";
import { TranslationPanel, type TranslationData } from "@/components/admin/translation-panel";
import { StatusBadge } from "@/components/admin/status-badge";
import { SaveIndicator, confirmUnpublish, snapshot, titleEnter, useUnsavedWarning } from "@/components/admin/use-unsaved";
import { EDITOR_FORM, EditorAside, EditorBar, useSaveShortcut } from "@/components/admin/editor-shell";
import { pageInputSchema, type PageInput } from "@/modules/content/schemas";
import { autosavePageAction, deletePagesAction, savePageAction } from "@/modules/content/page-actions";
import { restoreRevisionAction } from "@/modules/content/post-actions";
import { slugify, stripHtml, truncate } from "@/lib/utils";
import { adminUrl } from "@/lib/admin-path";

type Props = {
  initial: PageInput & { status: string };
  featuredImage: ImageRef;
  parents: { id: string; title: string }[];
  revisions: { id: string; title: string; createdAt: Date; isAutosave: boolean; authorName: string | null }[];
  siteUrl: string;
  translations: TranslationData | null;
};

const textSnap = (v: Partial<PageInput>) => snapshot(v.title, v.content);
const snap = (v: PageInput, featured: ImageRef) => snapshot({ ...v, id: null, status: null, featuredImageId: null }, featured?.id);
/** The saved snapshot after a draft's text (and nothing else) was autosaved. */
const withText = (saved: string, v: PageInput) => {
  const [fields, ...rest] = JSON.parse(saved) as unknown[];
  return snapshot({ ...(fields as object), title: v.title, content: v.content }, ...rest);
};

export function PageEditor(props: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pageId, setPageId] = useState(props.initial.id);
  const [status, setStatus] = useState<string>(props.initial.status);
  const [featured, setFeatured] = useState<ImageRef>(props.featuredImage);
  const [slugTouched, setSlugTouched] = useState(!!props.initial.id);
  const [panel, setPanel] = useState(false);
  const [autosaveRound, setAutosaveRound] = useState(0);
  // What the server holds, and the text the last autosave covered.
  const [savedSnap, setSavedSnap] = useState(() => snap(props.initial, props.featuredImage));
  const [savedText, setSavedText] = useState(() => textSnap(props.initial));
  const [autosavedText, setAutosavedText] = useState(savedText);
  const form = useForm<PageInput>({ resolver: zodResolver(pageInputSchema) as never, defaultValues: props.initial });
  const { register, control, setValue, getValues, formState } = form;
  const title = useWatch({ control, name: "title" });
  const content = useWatch({ control, name: "content" }) ?? "";
  const slug = useWatch({ control, name: "slug" }) ?? "";
  const publishedAt = useWatch({ control, name: "publishedAt" });
  const language = useWatch({ control, name: "language" });
  const translationOf = useWatch({ control, name: "translationOf" });

  useEffect(() => { if (!slugTouched) setValue("slug", slugify(title ?? "")); }, [title, slugTouched, setValue]);
  const values = useWatch({ control }) as PageInput;
  const dirty = snap(values, featured) !== savedSnap;
  const text = textSnap(values);
  const textChanged = text !== autosavedText;
  useUnsavedWarning(dirty);

  // Autosave: a draft gets its text updated; a published page only gets a backup revision.
  useEffect(() => {
    if (!textChanged || !pageId || pending) return;
    const t = setTimeout(async () => {
      const v = structuredClone(getValues());
      try {
        const r = await autosavePageAction(pageId, { title: v.title, content: v.content ?? "" });
        if (r.ok) {
          setAutosavedText(textSnap(v));
          if (status === "draft" && v.title.trim()) {
            setSavedSnap((s) => withText(s, v));
            setSavedText(textSnap(v));
          }
        }
      } catch {
        // Offline or signed out: the editor keeps showing "belum disimpan" and tries again.
      }
      setAutosaveRound((n) => n + 1);
    }, 20000);
    return () => clearTimeout(t);
  }, [textChanged, autosaveRound, pending, pageId, status, getValues]);

  const published = status === "published" || status === "scheduled";
  const submit = (next: string) =>
    form.handleSubmit((parsed) => {
      if (next === "draft" && published && !confirmUnpublish("Halaman")) return;
      const sent = structuredClone(getValues());
      const sentFeatured = featured;
      start(async () => {
        const r = await savePageAction({ ...parsed, id: pageId, status: next as PageInput["status"], featuredImageId: sentFeatured?.id ?? null });
        if (!r.ok) return void toast.error(r.error);
        toast.success(r.message);
        setStatus(r.data!.status);
        if ((getValues("slug") ?? "") === (sent.slug ?? "")) setValue("slug", r.data!.slug);
        setSavedSnap(snap({ ...sent, slug: r.data!.slug }, sentFeatured));
        setSavedText(textSnap(sent));
        setAutosavedText(textSnap(sent));
        if (!pageId) { setPageId(r.data!.id); router.replace(adminUrl(`/admin/pages/${r.data!.id}`)); }
        router.refresh();
      });
    }, () => toast.error("Belum disimpan. Periksa isian yang ditandai merah."))();

  const restore = (id: string) => start(async () => {
    const r = await restoreRevisionAction(id);
    if (!r.ok) return void toast.error(r.error);
    setValue("title", r.data!.title); setValue("content", r.data!.content);
    toast.info("Revisi dimuat. Simpan untuk menerapkan.");
  });

  // Ctrl+S never publishes: a draft stays a draft, a live page is updated.
  useSaveShortcut(() => { if (!pending) submit(published ? "published" : "draft"); });
  const isFuture = publishedAt ? new Date(publishedAt) > new Date() : false;
  return (
    <form onSubmit={(e) => e.preventDefault()} className={EDITOR_FORM}>
      <EditorBar
        back={adminUrl("/admin/pages")} backLabel="Halaman" preview={pageId ? `/preview/page/${pageId}` : undefined}
        info={<><span className="max-sm:hidden"><StatusBadge status={status} /></span><SaveIndicator isNew={!pageId} dirty={dirty} saving={pending} backedUp={!textChanged && text !== savedText} /></>}
        panelOpen={panel} onPanel={() => setPanel(!panel)}
      >
        <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={pending} onClick={() => submit("draft")}>{published ? "Jadikan Draf" : "Simpan Draf"}</Button>
        <Button type="button" size="sm" className="min-w-0 shrink" disabled={pending} onClick={() => submit("published")}>{pending && <Loader2 className="animate-spin" />}<span className="truncate">{isFuture ? "Jadwalkan" : published ? "Perbarui" : "Terbitkan"}</span></Button>
      </EditorBar>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div>
            <input {...register("title")} onKeyDown={titleEnter} placeholder="Judul halaman" className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/50" aria-label="Judul" />
            {formState.errors.title && <p className="text-xs text-destructive">{formState.errors.title.message}</p>}
            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <span>Permalink: {props.siteUrl}/</span>
              <input {...register("slug", { onChange: () => setSlugTouched(true) })} className="min-w-0 flex-1 rounded bg-muted px-1.5 py-0.5 font-mono outline-none" aria-label="Slug" />
            </div>
          </div>
          <Controller control={control} name="content" render={({ field }) => <RichTextEditor value={field.value ?? ""} onChange={field.onChange} />} />
          <Panel title="SEO" defaultOpen={false}>
            <Controller control={control} name="seo" render={({ field }) => (
              <SeoPanel value={{ title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, ...field.value }} onChange={field.onChange} fallbackTitle={title ?? ""} fallbackDescription={truncate(stripHtml(content), 160)} url={`${props.siteUrl}/${slug}`} />
            )} />
          </Panel>
        </div>
        <EditorAside open={panel} onClose={() => setPanel(false)}>
          <Panel title="Publikasi">
            <Field label="Tanggal terbit"><Input type="datetime-local" value={publishedAt ? toLocalInput(publishedAt) : ""} onChange={(e) => setValue("publishedAt", e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>
            {pageId && <Button type="button" variant="ghost" size="sm" className="w-full text-destructive" onClick={() => { if (confirm("Pindahkan ke sampah?")) start(async () => { await deletePagesAction([pageId]); router.push(adminUrl("/admin/pages")); }); }}><Trash2 /> Pindahkan ke sampah</Button>}
          </Panel>
          <Panel title="Atribut Halaman">
            <Field label="Template">
              <Select {...register("template")}>
                <option value="default">Default (dengan sidebar)</option>
                <option value="full-width">Lebar penuh</option>
                <option value="landing">Landing (tanpa judul)</option>
                <option value="contact">Kontak (dengan kartu email &amp; sosial media)</option>
                <option value="sitemap">Peta situs (daftar halaman &amp; artikel otomatis)</option>
              </Select>
            </Field>
            <Field label="Halaman induk">
              <Select {...register("parentId", { setValueAs: (v) => v || null })}>
                <option value="">(tidak ada)</option>
                {props.parents.filter((p) => p.id !== pageId).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </Select>
            </Field>
            <Field label="Urutan"><Input type="number" {...register("menuOrder", { valueAsNumber: true })} /></Field>
          </Panel>
          {props.translations && (
            <Panel title="Bahasa">
              <TranslationPanel
                kind="pages" id={pageId} data={props.translations}
                language={language} onLanguage={(v) => setValue("language", v, { shouldDirty: true })}
                translationOf={translationOf} onTranslationOf={(v) => setValue("translationOf", v, { shouldDirty: true })}
              />
            </Panel>
          )}
          <Panel title="Gambar unggulan"><FeaturedImageBox value={featured} onChange={setFeatured} editAlt /></Panel>
          {pageId && <Panel title={`Revisi (${props.revisions.length})`} defaultOpen={false}><RevisionsList revisions={props.revisions} onRestore={restore} /></Panel>}
        </EditorAside>
      </div>
    </form>
  );
}
