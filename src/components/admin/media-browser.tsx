"use client";
/** Media grid with upload, search, type filter and a details panel. Used by the Media Library page and the picker dialog. */
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FileText, Film, Loader2, Music, Search, Trash2, UploadCloud, Copy, Check, FolderPlus, FolderPen, FolderX } from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/card";
import { createFolderAction, deleteFolderAction, deleteMediaAction, mediaUsageAction, moveMediaAction, renameFolderAction, updateMediaAction } from "@/modules/media/actions";

export type MediaItem = {
  id: string; url: string; filename: string; originalName: string; mimeType: string; kind: string; size: number;
  width: number | null; height: number | null; alt: string | null; title: string | null; caption: string | null;
  variants: { width: number; url: string }[]; createdAt: string; folderId?: string | null;
};

export type MediaFolder = { id: string; name: string; parentId: string | null };

/** Folders as a flat list in tree order, with their depth (for indented <option>s). */
function folderTree(folders: MediaFolder[]) {
  const out: (MediaFolder & { depth: number })[] = [];
  const ids = new Set(folders.map((f) => f.id));
  const walk = (parent: string | null, depth: number) => {
    for (const f of folders.filter((x) => (x.parentId && ids.has(x.parentId) ? x.parentId : null) === parent)) {
      out.push({ ...f, depth });
      if (depth < 8) walk(f.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

function FolderOptions({ tree }: { tree: (MediaFolder & { depth: number })[] }) {
  return <>{tree.map((f) => <option key={f.id} value={f.id}>{"\u00a0\u00a0".repeat(f.depth)}{f.depth ? "└ " : ""}{f.name}</option>)}</>;
}

export function MediaBrowser({ mode = "library", accept = "all", onSelect }: { mode?: "library" | "picker"; accept?: "image" | "all"; onSelect?: (m: MediaItem) => void }) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState(accept === "image" ? "image" : "all");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [folders, setFolders] = useState<MediaFolder[]>([]);
  const [folder, setFolder] = useState("all"); // all | none | folder id
  const [, startFolder] = useTransition();
  const tree = folderTree(folders);
  const inFolder = folder !== "all" && folder !== "none" ? folder : null;
  const [uploading, setUploading] = useState(0);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/media?${new URLSearchParams({ q, kind, page: String(page), folder })}`);
    const data = await res.json();
    if (res.ok) {
      setItems(data.items);
      setFolders(data.folders ?? []);
      setPages(data.pages || 1);
    } else toast.error(data.error);
    setLoading(false);
  }, [q, kind, page, folder]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files);
    setUploading((n) => n + list.length);
    for (const file of list) {
      const fd = new FormData();
      fd.append("file", file);
      if (inFolder) fd.append("folderId", inFolder);
      const res = await fetch("/api/media", { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok) {
        setItems((prev) => [data.item, ...prev]);
        setSelected(data.item);
        toast.success(`${file.name} diunggah`);
      } else toast.error(`${file.name}: ${data.error}`);
      setUploading((n) => n - 1);
    }
  };

  return (
    <div
      className={cn("grid gap-4", mode === "library" ? "lg:grid-cols-[1fr_320px]" : "md:grid-cols-[1fr_280px]")}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}
    >
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Cari media…" className="pl-8" />
          </div>
          {accept !== "image" && (
            <Select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} className="w-40">
              <option value="all">Semua tipe</option>
              <option value="image">Gambar</option>
              <option value="document">Dokumen</option>
              <option value="video">Video</option>
              <option value="audio">Audio</option>
            </Select>
          )}
          <Select value={folder} onChange={(e) => { setFolder(e.target.value); setPage(1); setSelected(null); }} className="w-48" aria-label="Folder">
            <option value="all">Semua folder</option>
            <option value="none">Tanpa folder</option>
            <FolderOptions tree={tree} />
          </Select>
          <Button type="button" variant="outline" size="icon" title={inFolder ? "Folder baru di dalam folder ini" : "Folder baru"} aria-label="Folder baru" onClick={() => {
            const name = prompt(inFolder ? "Nama sub-folder baru:" : "Nama folder baru:");
            if (name?.trim()) startFolder(async () => {
              const r = await createFolderAction(name, inFolder);
              if (r.ok) { toast.success(r.message); setFolder(r.data!.id); } else toast.error(r.error);
            });
          }}><FolderPlus /></Button>
          {inFolder && (
            <>
              <Button type="button" variant="outline" size="icon" title="Ganti nama folder" aria-label="Ganti nama folder" onClick={() => {
                const cur = folders.find((f) => f.id === inFolder);
                const name = prompt("Nama folder:", cur?.name);
                if (name?.trim() && name !== cur?.name) startFolder(async () => {
                  const r = await renameFolderAction(inFolder, name);
                  if (r.ok) { toast.success(r.message); load(); } else toast.error(r.error);
                });
              }}><FolderPen /></Button>
              <Button type="button" variant="outline" size="icon" title="Hapus folder" aria-label="Hapus folder" onClick={() => {
                if (!confirm("Hapus folder ini? File di dalamnya tidak dihapus, hanya dipindah ke folder induk.")) return;
                startFolder(async () => {
                  const r = await deleteFolderAction(inFolder);
                  if (r.ok) { toast.success(r.message); setFolder("all"); } else toast.error(r.error);
                });
              }}><FolderX /></Button>
            </>
          )}
          <input ref={fileRef} type="file" multiple hidden accept={accept === "image" ? "image/*" : undefined} onChange={(e) => e.target.files && upload(e.target.files)} />
          <Button type="button" onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 className="animate-spin" /> : <UploadCloud />} Unggah
          </Button>
        </div>

        <div className={cn("rounded-xl border-2 border-dashed border-transparent transition-colors", drag && "border-primary bg-primary/5")}>
          {loading && !items.length ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">{Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="aspect-square" />)}</div>
          ) : items.length === 0 ? (
            <EmptyState icon={<UploadCloud />} title="Belum ada media" description="Seret & lepas file ke sini, atau klik Unggah. Gambar otomatis dikonversi ke WebP dengan ukuran responsif." />
          ) : (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
              {items.map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setSelected(m)}
                  onDoubleClick={() => onSelect?.(m)}
                  className={cn("group relative aspect-square overflow-hidden rounded-lg border bg-muted text-left", selected?.id === m.id && "ring-2 ring-primary ring-offset-2 ring-offset-background")}
                >
                  {m.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.variants.find((v) => v.width === 320)?.url ?? m.url} alt={m.alt ?? ""} className="size-full object-cover" loading="lazy" />
                  ) : (
                    <div className="flex size-full flex-col items-center justify-center gap-1 p-2 text-muted-foreground">
                      {m.kind === "video" ? <Film className="size-7" /> : m.kind === "audio" ? <Music className="size-7" /> : <FileText className="size-7" />}
                      <span className="line-clamp-2 break-all text-center text-[11px]">{m.filename}</span>
                    </div>
                  )}
                </button>
              ))}
              {Array.from({ length: uploading }).map((_, i) => <Skeleton key={`u${i}`} className="aspect-square" />)}
            </div>
          )}
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-center gap-2 text-sm">
            <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button>
            <span className="text-muted-foreground">{page} / {pages}</span>
            <Button type="button" size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Berikutnya</Button>
          </div>
        )}
      </div>

      <MediaDetails
        key={selected?.id ?? "none"}
        item={selected}
        mode={mode}
        tree={tree}
        onMoved={(m) => { setItems((prev) => (folder === "all" ? prev.map((x) => (x.id === m.id ? m : x)) : prev.filter((x) => x.id !== m.id))); setSelected(folder === "all" ? m : null); }}
        onSelect={onSelect}
        onSaved={(m) => { setItems((prev) => prev.map((x) => (x.id === m.id ? m : x))); setSelected(m); }}
        onDeleted={(id) => { setItems((prev) => prev.filter((x) => x.id !== id)); setSelected(null); }}
      />
    </div>
  );
}

function MediaDetails({ item, mode, tree, onSelect, onSaved, onDeleted, onMoved }: { item: MediaItem | null; mode: string; tree: (MediaFolder & { depth: number })[]; onSelect?: (m: MediaItem) => void; onSaved: (m: MediaItem) => void; onDeleted: (id: string) => void; onMoved: (m: MediaItem) => void }) {
  const [form, setForm] = useState({ filename: item?.filename ?? "", alt: item?.alt ?? "", title: item?.title ?? "", caption: item?.caption ?? "" });
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  if (!item) return <div className="hidden rounded-xl border bg-surface p-5 text-sm text-muted-foreground md:block">Pilih media untuk melihat detail.</div>;

  const save = () =>
    start(async () => {
      const r = await updateMediaAction({ id: item.id, ...form });
      if (r.ok) { toast.success(r.message); onSaved({ ...item, ...form }); } else toast.error(r.error);
    });
  const remove = () => {
    start(async () => {
      const usage = await mediaUsageAction(item.id);
      if (!usage.ok) return void toast.error(usage.error);
      const used = usage.data ?? [];
      const warning = used.length
        ? `PERHATIAN: “${item.filename}” masih dipakai di:\n\n${used.slice(0, 8).map((u) => `• ${u}`).join("\n")}${used.length > 8 ? `\n• dan ${used.length - 8} lainnya` : ""}\n\nJika dihapus, gambar atau tautan di tempat itu akan rusak. File tidak bisa dikembalikan. Tetap hapus?`
        : `“${item.filename}” tidak ditemukan dipakai di konten situs. Hapus secara permanen? File tidak bisa dikembalikan.`;
      if (!confirm(warning)) return;
      const r = await deleteMediaAction(item.id);
      if (r.ok) { toast.success(r.message); onDeleted(item.id); } else toast.error(r.error);
    });
  };
  const absolute = typeof window !== "undefined" ? new URL(item.url, window.location.origin).toString() : item.url;

  return (
    <div className="space-y-4 rounded-xl border bg-background p-4">
      {item.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.url} alt={item.alt ?? ""} className="max-h-56 w-full rounded-lg bg-muted object-contain" />
      ) : item.kind === "video" ? (
        <video src={item.url} controls className="w-full rounded-lg" />
      ) : item.kind === "audio" ? (
        <audio src={item.url} controls className="w-full" />
      ) : (
        <a href={item.url} target="_blank" className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm"><FileText className="size-5" /> Buka dokumen</a>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <dt>Tipe</dt><dd className="truncate">{item.mimeType}</dd>
        <dt>Ukuran</dt><dd>{formatBytes(item.size)}{item.width ? ` · ${item.width}×${item.height}px` : ""}</dd>
        {item.variants.length > 0 && (<><dt>Varian</dt><dd>{item.variants.map((v) => `${v.width}w`).join(", ")}</dd></>)}
      </dl>
      <div className="flex gap-2">
        <Input readOnly value={absolute} className="h-8 text-xs" />
        <Button type="button" size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(absolute); setCopied(true); setTimeout(() => setCopied(false), 1500); }} aria-label="Salin URL">
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
      <Field label="Folder">
        <Select value={item.folderId ?? ""} disabled={pending} onChange={(e) => {
          const to = e.target.value || null;
          start(async () => {
            const r = await moveMediaAction([item.id], to);
            if (r.ok) { toast.success(r.message); onMoved({ ...item, ...form, folderId: to }); } else toast.error(r.error);
          });
        }}>
          <option value="">Tanpa folder</option>
          <FolderOptions tree={tree} />
        </Select>
      </Field>
      <Field label="Nama file"><Input value={form.filename} onChange={(e) => setForm({ ...form, filename: e.target.value })} /></Field>
      {item.kind === "image" && <Field label="Alt text" hint="Deskripsi untuk aksesibilitas & SEO"><Input value={form.alt} onChange={(e) => setForm({ ...form, alt: e.target.value })} /></Field>}
      <Field label="Judul"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
      <Field label="Caption"><Textarea rows={2} value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} /></Field>
      <div className="flex flex-wrap gap-2">
        {mode === "picker" && onSelect && <Button type="button" onClick={() => onSelect({ ...item, ...form })}>Gunakan media ini</Button>}
        <Button type="button" variant={mode === "picker" ? "outline" : "default"} onClick={save} disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan</Button>
        {mode === "library" && <Button type="button" variant="ghost" className="text-destructive" onClick={remove} disabled={pending}><Trash2 /> Hapus</Button>}
      </div>
    </div>
  );
}
