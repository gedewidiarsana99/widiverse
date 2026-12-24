"use client";
/** Post editor: React Hook Form + Zod, Tiptap content, autosave, publishing panel, taxonomy, SEO, revisions. */
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, Eye, Loader2, Trash2, X, CloudCheck, CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { FeaturedImageBox, Panel, RevisionsList, SeoPanel, toLocalInput, type ImageRef } from "@/components/admin/editor-panels";
import { TranslationPanel, type TranslationData } from "@/components/admin/translation-panel";
import { StatusBadge } from "@/components/admin/status-badge";
import { postInputSchema, type PostInput } from "@/modules/content/schemas";
import { autosavePostAction, restoreRevisionAction, savePostAction, trashPostsAction } from "@/modules/content/post-actions";
import { slugify, stripHtml, truncate } from "@/lib/utils";
import { postPath, type PermalinkStructure } from "@/lib/permalink";
import { adminUrl } from "@/lib/admin-path";
import { EditorialNotes, type EditorialNote } from "./editorial-notes";

type Props = {
  initial: PostInput & { status: string };
  featuredImage: ImageRef;
  categories: { id: string; name: string; depth: number }[];
  authors: { id: string; name: string }[];
  series: { id: string; name: string; nextPart: number }[];
  reviewers: { id: string; name: string }[];
  notes: EditorialNote[];
  currentUserId: string;
  canEditCoAuthors: boolean;
  revisions: { id: string; title: string; createdAt: Date; isAutosave: boolean; authorName: string | null }[];
  canPublish: boolean;
  canChangeAuthor: boolean;
  autosaveSeconds: number;
  siteUrl: string;
  permalink: PermalinkStructure;
  translations: TranslationData | null;
};

export function PostEditor(props: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [postId, setPostId] = useState(props.initial.id);
  const [status, setStatus] = useState<string>(props.initial.status);
  const [featured, setFeatured] = useState<ImageRef>(props.featuredImage);
  const [tagInput, setTagInput] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving">("saved");
  const [slugTouched, setSlugTouched] = useState(!!props.initial.id);

  const form = useForm<PostInput>({ resolver: zodResolver(postInputSchema) as never, defaultValues: props.initial });
  const { register, control, setValue, getValues, formState } = form;
  const title = useWatch({ control, name: "title" });
  const content = useWatch({ control, name: "content" }) ?? "";
  const tags = useWatch({ control, name: "tags" }) ?? [];
  const slug = useWatch({ control, name: "slug" }) ?? "";
  const publishedAt = useWatch({ control, name: "publishedAt" });
  const mainAuthorId = useWatch({ control, name: "authorId" });
  const language = useWatch({ control, name: "language" });
  const seriesName = useWatch({ control, name: "seriesName" }) ?? "";
  const translationOf = useWatch({ control, name: "translationOf" });

  // auto slug from title for new posts
  useEffect(() => {
    if (!slugTouched) setValue("slug", slugify(title ?? ""));
  }, [title, slugTouched, setValue]);


  // autosave
  useEffect(() => {
    if (saveState !== "dirty") return;
    const t = setTimeout(async () => {
      const v = getValues();
      if (!v.title?.trim()) return;
      setSaveState("saving");
      if (!postId) {
        const r = await savePostAction({ ...v, status: "draft", featuredImageId: featured?.id ?? null });
        if (r.ok && r.data) {
          setPostId(r.data.id);
          setStatus("draft");
          window.history.replaceState(null, "", adminUrl(`/admin/posts/${r.data.id}`));
        }
        setSaveState(r.ok ? "saved" : "dirty");
      } else {
        const r = await autosavePostAction(postId, { title: v.title, content: v.content ?? "", excerpt: v.excerpt });
        setSaveState(r.ok ? "saved" : "dirty");
      }
    }, props.autosaveSeconds * 1000);
    return () => clearTimeout(t);
  }, [saveState, postId, getValues, featured, props.autosaveSeconds]);

  // warn on unload with unsaved changes
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (saveState !== "saved") e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [saveState]);

  const submit = (nextStatus: string) =>
    form.handleSubmit((values) =>
      start(async () => {
        const r = await savePostAction({ ...values, id: postId, status: nextStatus as PostInput["status"], featuredImageId: featured?.id ?? null });
        if (!r.ok) {
          toast.error(r.error);
          for (const [k, msgs] of Object.entries(r.fieldErrors ?? {})) form.setError(k as never, { message: msgs[0] });
          return;
        }
        toast.success(r.message);
        setStatus(r.data!.status);
        setValue("slug", r.data!.slug);
        setSaveState("saved");
        if (!postId) { setPostId(r.data!.id); router.replace(adminUrl(`/admin/posts/${r.data!.id}`)); }
        router.refresh();
      }),
    )();

  const addTag = () => {
    const t = tagInput.trim().replace(/,$/, "");
    if (t && !tags.includes(t)) setValue("tags", [...tags, t]);
    setTagInput("");
  };

  const restore = (revId: string) =>
    start(async () => {
      const r = await restoreRevisionAction(revId);
      if (!r.ok) return void toast.error(r.error);
      setValue("title", r.data!.title);
      setValue("content", r.data!.content);
      setValue("excerpt", r.data!.excerpt ?? "");
      toast.info("Revisi dimuat ke editor. Klik Simpan/Perbarui untuk menerapkan.");
    });

  const trash = () => {
    if (!postId || !confirm("Pindahkan artikel ini ke tempat sampah?")) return;
    start(async () => {
      const r = await trashPostsAction([postId]);
      if (r.ok) { toast.success(r.message); router.push(adminUrl("/admin/posts")); } else toast.error(r.error);
    });
  };

  const isFuture = publishedAt ? new Date(publishedAt) > new Date() : false;
  const published = status === "published" || status === "scheduled";
  const primaryLabel = !props.canPublish ? "Kirim untuk Review" : isFuture ? "Jadwalkan" : published ? "Perbarui" : "Terbitkan";
  const publicUrl = props.siteUrl.replace(/\/$/, "") + postPath({ slug: slug || "slug", publishedAt: publishedAt ? new Date(publishedAt) : new Date() }, props.permalink);
  const errors = formState.errors;

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(props.canPublish ? (isFuture ? "scheduled" : "published") : "pending"); }} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm"><Link href={adminUrl("/admin/posts")}><ArrowLeft /> Artikel</Link></Button>
        <StatusBadge status={status} />
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {saveState === "saving" ? <><Loader2 className="size-3.5 animate-spin" /> Menyimpan…</> : saveState === "dirty" ? <><CloudUpload className="size-3.5" /> Perubahan belum disimpan</> : <><CloudCheck className="size-3.5" /> Tersimpan</>}
        </span>
        <div className="flex-1" />
        {postId && <Button asChild variant="outline" size="sm"><Link href={`/preview/post/${postId}`} target="_blank"><Eye /> Pratinjau</Link></Button>}
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => submit(status === "pending" ? "pending" : "draft")}>Simpan Draf</Button>
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{primaryLabel}</Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div>
            <input {...register("title", { onChange: () => setSaveState("dirty") })} placeholder="Tambahkan judul" className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/50" aria-label="Judul" />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <span className="shrink-0">Permalink: {props.siteUrl.replace(/\/$/, "")}{postPath({ slug: "", publishedAt: publishedAt ? new Date(publishedAt) : new Date() }, props.permalink)}</span>
              <input {...register("slug", { onChange: () => setSlugTouched(true) })} className="min-w-0 flex-1 rounded border-0 bg-muted px-1.5 py-0.5 font-mono text-xs outline-none focus:ring-1 focus:ring-ring" aria-label="Slug" />
            </div>
          </div>
          <Controller control={control} name="content" render={({ field }) => <RichTextEditor value={field.value ?? ""} onChange={(v) => { field.onChange(v); setSaveState("dirty"); }} />} />
          <Panel title="Ringkasan (Excerpt)">
            <Textarea rows={3} {...register("excerpt")} placeholder={truncate(stripHtml(content), 200) || "Ringkasan singkat artikel…"} />
          </Panel>
          <Panel title="SEO" defaultOpen={false}>
            <Controller
              control={control}
              name="seo"
              render={({ field }) => (
                <SeoPanel
                  value={{ title: "", description: "", canonical: "", ogImage: "", noindex: false, nofollow: false, ...field.value }}
                  onChange={field.onChange}
                  fallbackTitle={title ?? ""}
                  fallbackDescription={getValues("excerpt") || truncate(stripHtml(content), 160)}
                  url={publicUrl}
                  errors={{ "seo.canonical": errors.seo?.canonical?.message ? [errors.seo.canonical.message] : undefined }}
                />
              )}
            />
          </Panel>
        </div>

        <aside className="space-y-4">
          <Panel title="Publikasi">
            <Field label="Status">
              <Select value={status === "scheduled" || status === "published" ? "published" : status} onChange={(e) => setStatus(e.target.value)} disabled={!props.canPublish}>
                <option value="draft">Draf</option>
                <option value="pending">Menunggu review</option>
                {props.canPublish && <option value="published">Terbit</option>}
                {props.canPublish && <option value="private">Privat</option>}
              </Select>
            </Field>
            <Field label="Tanggal terbit" hint="Isi tanggal mendatang untuk menjadwalkan" error={errors.publishedAt?.message}>
              <Input type="datetime-local" value={publishedAt ? toLocalInput(publishedAt) : ""} onChange={(e) => setValue("publishedAt", e.target.value ? new Date(e.target.value).toISOString() : null)} />
            </Field>
            {props.canChangeAuthor && (
              <Field label="Penulis">
                <Select {...register("authorId")}>{props.authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
              </Field>
            )}
            <label className="flex items-center gap-2 text-sm"><Checkbox {...register("allowComments")} /> Izinkan komentar</label>
            <label className="flex items-center gap-2 text-sm"><Checkbox {...register("isFeatured")} /> Artikel unggulan</label>
            {status !== "draft" && status !== "pending" && props.canPublish && (
              <Button type="button" size="sm" variant="secondary" className="w-full" onClick={() => submit(status === "private" ? "private" : isFuture ? "scheduled" : "published")} disabled={pending}>
                Simpan dengan status: {status}
              </Button>
            )}
            {postId && <Button type="button" variant="ghost" size="sm" className="w-full text-destructive" onClick={trash}><Trash2 /> Pindahkan ke sampah</Button>}
          </Panel>

          {props.translations && (
            <Panel title="Bahasa">
              <TranslationPanel
                kind="posts" id={postId} data={props.translations}
                language={language} onLanguage={(v) => setValue("language", v, { shouldDirty: true })}
                translationOf={translationOf} onTranslationOf={(v) => setValue("translationOf", v, { shouldDirty: true })}
              />
            </Panel>
          )}

          <Panel title="Redaksi">
            <Field label="Reviewer" hint="Editor yang diminta memeriksa artikel ini. Ia mendapat notifikasi.">
              <Select {...register("assigneeId", { setValueAs: (v) => v || null })}>
                <option value="">— Belum ditugaskan —</option>
                {props.reviewers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Select>
            </Field>
            {props.canEditCoAuthors && props.authors.length > 1 && (
              <Controller
                control={control}
                name="coAuthorIds"
                render={({ field }) => (
                  <div>
                    <p className="mb-1.5 text-sm font-medium">Penulis bersama</p>
                    <div className="max-h-40 space-y-1.5 overflow-y-auto">
                      {props.authors.filter((a) => a.id !== mainAuthorId).map((a) => (
                        <label key={a.id} className="flex items-center gap-2 text-sm">
                          <Checkbox checked={field.value?.includes(a.id) ?? false} onChange={(e) => field.onChange(e.target.checked ? [...(field.value ?? []), a.id] : (field.value ?? []).filter((x) => x !== a.id))} />
                          {a.name}
                        </label>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Ikut bisa mengedit artikel dan namanya tampil di samping penulis.</p>
                  </div>
                )}
              />
            )}
          </Panel>

          {postId && (
            <Panel title={`Catatan redaksi (${props.notes.length})`} defaultOpen={props.notes.length > 0}>
              <EditorialNotes postId={postId} notes={props.notes} currentUserId={props.currentUserId} canDeleteAny={props.canChangeAuthor} />
            </Panel>
          )}

          <Panel title="Kategori">
            <Controller
              control={control}
              name="categoryIds"
              render={({ field }) => (
                <div className="max-h-56 space-y-1.5 overflow-y-auto">
                  {props.categories.length === 0 && <p className="text-sm text-muted-foreground">Belum ada kategori.</p>}
                  {props.categories.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-sm" style={{ paddingLeft: c.depth * 16 }}>
                      <Checkbox checked={field.value?.includes(c.id) ?? false} onChange={(e) => field.onChange(e.target.checked ? [...(field.value ?? []), c.id] : (field.value ?? []).filter((x) => x !== c.id))} />
                      {c.name}
                    </label>
                  ))}
                </div>
              )}
            />
          </Panel>

          <Panel title="Tag">
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs">
                  {t}
                  <button type="button" onClick={() => setValue("tags", tags.filter((x) => x !== t))} aria-label={`Hapus tag ${t}`}><X className="size-3" /></button>
                </span>
              ))}
            </div>
            <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(); } }} onBlur={addTag} placeholder="Tambah tag, tekan Enter" />
          </Panel>

          <Panel title="Seri" defaultOpen={!!props.initial.seriesName}>
            <Field label="Nama seri" htmlFor="series-name" hint="Pilih yang ada atau ketik nama baru. Kosongkan jika bukan bagian dari seri." error={errors.seriesName?.message}>
              <Input
                id="series-name" list="series-list" autoComplete="off"
                {...register("seriesName", { onChange: (e) => {
                  const s = props.series.find((x) => x.name === e.target.value);
                  if (s && s.name !== props.initial.seriesName) setValue("seriesPart", s.nextPart);
                } })}
              />
            </Field>
            <datalist id="series-list">{props.series.map((s) => <option key={s.id} value={s.name} />)}</datalist>
            {seriesName.trim() && (
              <Field label="Bagian ke-" htmlFor="series-part" error={errors.seriesPart?.message}>
                <Input id="series-part" type="number" min={1} max={999} {...register("seriesPart")} />
              </Field>
            )}
          </Panel>

          <Panel title="Gambar unggulan">
            <FeaturedImageBox value={featured} onChange={(v) => { setFeatured(v); setSaveState("dirty"); }} />
          </Panel>

          {postId && (
            <Panel title={`Revisi (${props.revisions.length})`} defaultOpen={false}>
              <RevisionsList revisions={props.revisions} onRestore={restore} />
            </Panel>
          )}
        </aside>
      </div>
    </form>
  );
}
