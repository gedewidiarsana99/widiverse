"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, Eye, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { FeaturedImageBox, Panel, RevisionsList, SeoPanel, toLocalInput, type ImageRef } from "@/components/admin/editor-panels";
import { TranslationPanel, type TranslationData } from "@/components/admin/translation-panel";
import { StatusBadge } from "@/components/admin/status-badge";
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

export function PageEditor(props: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pageId, setPageId] = useState(props.initial.id);
  const [status, setStatus] = useState<string>(props.initial.status);
  const [featured, setFeatured] = useState<ImageRef>(props.featuredImage);
  const [slugTouched, setSlugTouched] = useState(!!props.initial.id);
  const [dirty, setDirty] = useState(false);
  const form = useForm<PageInput>({ resolver: zodResolver(pageInputSchema) as never, defaultValues: props.initial });
  const { register, control, setValue, getValues, formState } = form;
  const title = useWatch({ control, name: "title" });
  const content = useWatch({ control, name: "content" }) ?? "";
  const slug = useWatch({ control, name: "slug" }) ?? "";
  const publishedAt = useWatch({ control, name: "publishedAt" });
  const language = useWatch({ control, name: "language" });
  const translationOf = useWatch({ control, name: "translationOf" });

  useEffect(() => { if (!slugTouched) setValue("slug", slugify(title ?? "")); }, [title, slugTouched, setValue]);
  useEffect(() => {
    if (!dirty || !pageId) return;
    const t = setTimeout(async () => { await autosavePageAction(pageId, { title: getValues("title"), content: getValues("content") ?? "" }); setDirty(false); }, 20000);
    return () => clearTimeout(t);
  }, [dirty, pageId, getValues]);

  const submit = (next: string) =>
    form.handleSubmit((values) =>
      start(async () => {
        const r = await savePageAction({ ...values, id: pageId, status: next as PageInput["status"], featuredImageId: featured?.id ?? null });
        if (!r.ok) return void toast.error(r.error);
        toast.success(r.message);
        setStatus(r.data!.status);
        setValue("slug", r.data!.slug);
        setDirty(false);
        if (!pageId) { setPageId(r.data!.id); router.replace(adminUrl(`/admin/pages/${r.data!.id}`)); }
        router.refresh();
      }),
    )();

  const restore = (id: string) => start(async () => {
    const r = await restoreRevisionAction(id);
    if (!r.ok) return void toast.error(r.error);
    setValue("title", r.data!.title); setValue("content", r.data!.content);
    toast.info("Revisi dimuat. Simpan untuk menerapkan.");
  });

  const published = status === "published" || status === "scheduled";
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit("published"); }} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm"><Link href={adminUrl("/admin/pages")}><ArrowLeft /> Halaman</Link></Button>
        <StatusBadge status={status} />
        <div className="flex-1" />
        {pageId && <Button asChild variant="outline" size="sm"><Link href={`/preview/page/${pageId}`} target="_blank"><Eye /> Pratinjau</Link></Button>}
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => submit("draft")}>Simpan Draf</Button>
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{published ? "Perbarui" : "Terbitkan"}</Button>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div>
            <input {...register("title")} placeholder="Judul halaman" className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/50" aria-label="Judul" />
            {formState.errors.title && <p className="text-xs text-destructive">{formState.errors.title.message}</p>}
            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <span>Permalink: {props.siteUrl}/</span>
              <input {...register("slug", { onChange: () => setSlugTouched(true) })} className="min-w-0 flex-1 rounded bg-muted px-1.5 py-0.5 font-mono outline-none" aria-label="Slug" />
            </div>
          </div>
          <Controller control={control} name="content" render={({ field }) => <RichTextEditor value={field.value ?? ""} onChange={(v) => { field.onChange(v); setDirty(true); }} />} />
          <Panel title="SEO" defaultOpen={false}>
            <Controller control={control} name="seo" render={({ field }) => (
              <SeoPanel value={{ title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, ...field.value }} onChange={field.onChange} fallbackTitle={title ?? ""} fallbackDescription={truncate(stripHtml(content), 160)} url={`${props.siteUrl}/${slug}`} />
            )} />
          </Panel>
        </div>
        <aside className="space-y-4">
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
          <Panel title="Gambar unggulan"><FeaturedImageBox value={featured} onChange={setFeatured} /></Panel>
          {pageId && <Panel title={`Revisi (${props.revisions.length})`} defaultOpen={false}><RevisionsList revisions={props.revisions} onRestore={restore} /></Panel>}
        </aside>
      </div>
    </form>
  );
}
