"use client";
/** Post editor: React Hook Form + Zod, Tiptap content, autosave, publishing panel, taxonomy, SEO, revisions. */
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy, Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { FeaturedImageBox, Panel, RevisionsList, SeoPanel, toLocalInput, type ImageRef } from "@/components/admin/editor-panels";
import { TranslationPanel, type TranslationData } from "@/components/admin/translation-panel";
import { StatusBadge } from "@/components/admin/status-badge";
import { SaveIndicator, confirmUnpublish, snapshot, titleEnter, useUnsavedWarning } from "@/components/admin/use-unsaved";
import { EDITOR_FORM, EditorAside, EditorBar, useSaveShortcut } from "@/components/admin/editor-shell";
import { postInputSchema, type PostInput } from "@/modules/content/schemas";
import { autosavePostAction, duplicatePostAction, restoreRevisionAction, savePostAction, trashPostsAction } from "@/modules/content/post-actions";
import { slugify, stripHtml, truncate } from "@/lib/utils";
import { postPath, type PermalinkStructure } from "@/lib/permalink";
import { adminUrl } from "@/lib/admin-path";
import { EditorialNotes, type EditorialNote } from "./editorial-notes";
import { CategoryPicker } from "./category-picker";
import { IssueList, PublishDialog, findIssues } from "./publish-check";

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
  canCreateCategory: boolean;
  canChangeAuthor: boolean;
  autosaveSeconds: number;
  siteUrl: string;
  permalink: PermalinkStructure;
  translations: TranslationData | null;
};

/** The status panel has no "scheduled": that is "published" with a future date. */
const selectable = (status: string) => (status === "scheduled" ? "published" : status);
const textSnap = (v: Partial<PostInput>) => snapshot(v.title, v.content, v.excerpt);
const snap = (v: PostInput, status: string, featured: ImageRef) => snapshot({ ...v, id: null, status: null, featuredImageId: null }, status, featured?.id);
/** The saved snapshot after a draft's text (and nothing else) was autosaved. */
const withText = (saved: string, v: PostInput) => {
  const [fields, ...rest] = JSON.parse(saved) as unknown[];
  return snapshot({ ...(fields as object), title: v.title, content: v.content, excerpt: v.excerpt }, ...rest);
};

export function PostEditor(props: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [postId, setPostId] = useState(props.initial.id);
  // The status chosen in the panel, and the one the article really has.
  const [status, setStatus] = useState<string>(selectable(props.initial.status));
  const [savedStatus, setSavedStatus] = useState<string>(props.initial.status);
  const [featured, setFeatured] = useState<ImageRef>(props.featuredImage);
  const [panel, setPanel] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [autosaving, setAutosaving] = useState(false);
  const [autosaveRound, setAutosaveRound] = useState(0);
  // What the server holds, and the text the last autosave covered.
  const [savedSnap, setSavedSnap] = useState(() => snap(props.initial, selectable(props.initial.status), props.featuredImage));
  const [savedText, setSavedText] = useState(() => textSnap(props.initial));
  const [autosavedText, setAutosavedText] = useState(savedText);
  const [checking, setChecking] = useState(false);
  // A draft that was never public keeps its slug in step with the title until one of them is set by hand.
  const [slugTouched, setSlugTouched] = useState(() => !!props.initial.id && !(props.initial.status === "draft" && !props.initial.publishedAt && props.initial.slug === slugify(props.initial.title)));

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

  const values = useWatch({ control }) as PostInput;
  const dirty = snap(values, status, featured) !== savedSnap;
  const text = textSnap(values);
  const textChanged = text !== autosavedText;
  useUnsavedWarning(dirty);

  /** Takes over what the server stored, leaving anything typed since the request untouched. */
  const markSaved = (sent: PostInput, sentFeatured: ImageRef, serverSlug: string, serverStatus: string) => {
    if ((getValues("slug") ?? "") === (sent.slug ?? "")) setValue("slug", serverSlug);
    setSavedStatus(serverStatus);
    setSavedSnap(snap({ ...sent, slug: serverSlug }, selectable(serverStatus), sentFeatured));
    setSavedText(textSnap(sent));
    setAutosavedText(textSnap(sent));
  };

  // auto slug from title for new posts
  useEffect(() => {
    if (!slugTouched) setValue("slug", slugify(title ?? ""));
  }, [title, slugTouched, setValue]);

  // Autosave: a new article becomes a draft, a draft gets its text updated, and
  // a published article only gets a backup revision (so it stays "unsaved").
  useEffect(() => {
    if (!textChanged || pending) return;
    const t = setTimeout(async () => {
      const v = structuredClone(getValues());
      if (!v.title?.trim()) return setAutosaveRound((n) => n + 1);
      setAutosaving(true);
      try {
        if (!postId) {
          const r = await savePostAction({ ...v, status: "draft", featuredImageId: featured?.id ?? null });
          if (r.ok && r.data) {
            setPostId(r.data.id);
            markSaved(v, featured, r.data.slug, r.data.status);
          }
        } else {
          const r = await autosavePostAction(postId, { title: v.title, content: v.content ?? "", excerpt: v.excerpt });
          if (r.ok) {
            setAutosavedText(textSnap(v));
            if (savedStatus === "draft" || savedStatus === "pending") {
              setSavedSnap((s) => withText(s, v));
              setSavedText(textSnap(v));
            }
          }
        }
      } catch {
        // Offline or signed out: the editor keeps showing "belum disimpan" and tries again.
      }
      setAutosaving(false);
      setAutosaveRound((n) => n + 1);
    }, props.autosaveSeconds * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the timer must not restart on every keystroke
  }, [textChanged, autosaveRound, pending, postId, savedStatus, featured, props.autosaveSeconds]);

  // After autosave made a draft of a new article, a reload must reopen that draft. The address is
  // changed behind Next.js's back on purpose: if the router knew, the next server action would load
  // the edit page in place of this editor and drop everything not saved yet.
  useEffect(() => {
    if (props.initial.id || !postId) return;
    const url = adminUrl(`/admin/posts/${postId}`);
    if (location.pathname !== url) History.prototype.replaceState.call(window.history, window.history.state, "", url);
  });

  const submit = (nextStatus: string) =>
    form.handleSubmit((parsed) => {
      if (nextStatus !== "published" && nextStatus !== "scheduled" && published && !confirmUnpublish("Artikel")) return;
      const sent = structuredClone(getValues());
      const sentFeatured = featured;
      start(async () => {
        const r = await savePostAction({ ...parsed, id: postId, status: nextStatus as PostInput["status"], featuredImageId: sentFeatured?.id ?? null });
        if (!r.ok) {
          toast.error(r.error);
          for (const [k, msgs] of Object.entries(r.fieldErrors ?? {})) form.setError(k as never, { message: msgs[0] });
          return;
        }
        toast.success(r.message);
        setStatus(selectable(r.data!.status));
        markSaved(sent, sentFeatured, r.data!.slug, r.data!.status);
        if (!props.initial.id) { setPostId(r.data!.id); router.replace(adminUrl(`/admin/posts/${r.data!.id}`)); }
        router.refresh();
      });
    }, (bad) => {
      if (!bad.title) setPanel(true);
      toast.error("Belum disimpan. Periksa isian yang ditandai merah.");
    })();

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

  const duplicate = () => {
    if (!postId) return;
    start(async () => {
      const r = await duplicatePostAction(postId);
      if (r.ok) { toast.success(r.message); router.push(adminUrl(`/admin/posts/${r.data!.id}`)); } else toast.error(r.error);
    });
  };

  const isFuture = publishedAt ? new Date(publishedAt) > new Date() : false;
  const published = savedStatus === "published" || savedStatus === "scheduled";
  // What the main button does: for a live article it follows the chosen status; for a draft it publishes.
  const target = !props.canPublish ? "pending"
    : status === "private" ? "private"
    : published && status !== "published" ? status
    : isFuture ? "scheduled" : "published";
  const primaryLabel = !props.canPublish ? "Kirim untuk Review"
    : target === "private" ? "Simpan sebagai Privat"
    : target === "draft" ? "Jadikan Draf"
    : target === "pending" ? "Simpan untuk Review"
    : isFuture ? "Jadwalkan" : published ? "Perbarui" : "Terbitkan";
  // While a new article is being created by autosave, a second save would make a copy.
  const busy = pending || (autosaving && !postId);
  const draftTarget = status === "pending" && !published ? "pending" : "draft";
  // Ctrl+S never publishes: a draft stays a draft, a live article is updated.
  useSaveShortcut(() => { if (!busy) submit(published || savedStatus === "private" ? target : draftTarget); });
  const issues = findIssues(values, featured);
  const important = issues.filter((i) => !i.tip).length;
  // Going public for the first time (or to a reviewer) shows what is missing first.
  const primary = () => {
    if (!published && target !== "private" && title?.trim() && important) setChecking(true);
    else submit(target);
  };
  const publicUrl = props.siteUrl.replace(/\/$/, "") + postPath({ slug: slug || "slug", publishedAt: publishedAt ? new Date(publishedAt) : new Date() }, props.permalink);
  const errors = formState.errors;

  return (
    <form onSubmit={(e) => e.preventDefault()} className={EDITOR_FORM}>
      <EditorBar
        back={adminUrl("/admin/posts")} backLabel="Artikel" preview={postId ? `/preview/post/${postId}` : undefined}
        info={<><span className="max-sm:hidden"><StatusBadge status={savedStatus} /></span><SaveIndicator isNew={!postId} dirty={dirty} saving={autosaving || pending} backedUp={!textChanged && text !== savedText} /></>}
        panelOpen={panel} onPanel={() => setPanel(!panel)}
      >
        <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={busy} onClick={() => submit(draftTarget)}>{published ? "Jadikan Draf" : "Simpan Draf"}</Button>
        <Button type="button" size="sm" className="min-w-0 shrink" disabled={busy} onClick={primary}>{pending && <Loader2 className="animate-spin" />}<span className="truncate">{primaryLabel}</span></Button>
      </EditorBar>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div>
            <input {...register("title")} onKeyDown={titleEnter} placeholder="Tambahkan judul" className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/50" aria-label="Judul" />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <span className="shrink-0">Permalink: {props.siteUrl.replace(/\/$/, "")}{postPath({ slug: "", publishedAt: publishedAt ? new Date(publishedAt) : new Date() }, props.permalink)}</span>
              <input {...register("slug", { onChange: () => setSlugTouched(true) })} className="min-w-0 flex-1 rounded border-0 bg-muted px-1.5 py-0.5 font-mono text-xs outline-none focus:ring-1 focus:ring-ring" aria-label="Slug" />
            </div>
          </div>
          <Controller control={control} name="content" render={({ field }) => <RichTextEditor value={field.value ?? ""} onChange={field.onChange} />} />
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

        <EditorAside open={panel} onClose={() => setPanel(false)}>
          <Panel title="Publikasi">
            <Field label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value)} disabled={!props.canPublish}>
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
            {postId && <Button type="button" variant="ghost" size="sm" className="w-full" onClick={duplicate} disabled={pending || dirty} title={dirty ? "Simpan perubahan dulu" : undefined}><Copy /> Duplikat artikel</Button>}
            {postId && <Button type="button" variant="ghost" size="sm" className="w-full text-destructive" onClick={trash}><Trash2 /> Pindahkan ke sampah</Button>}
          </Panel>

          <Panel title="Kategori">
            <Controller
              control={control}
              name="categoryIds"
              render={({ field }) => <CategoryPicker categories={props.categories} value={field.value ?? []} onChange={field.onChange} canCreate={props.canCreateCategory} />}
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

          <Panel title="Gambar unggulan">
            <FeaturedImageBox value={featured} onChange={setFeatured} editAlt />
          </Panel>

          <Panel title={important ? `Pemeriksaan (${important} belum lengkap)` : "Pemeriksaan"}>
            <IssueList issues={issues} />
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

          {postId && (
            <Panel title={`Revisi (${props.revisions.length})`} defaultOpen={false}>
              <RevisionsList revisions={props.revisions} onRestore={restore} />
            </Panel>
          )}
        </EditorAside>
      </div>
      <PublishDialog
        open={checking} issues={issues} action={primaryLabel}
        onClose={() => setChecking(false)}
        onFix={() => { setChecking(false); setPanel(true); }}
        onPublish={() => { setChecking(false); submit(target); }}
      />
    </form>
  );
}
