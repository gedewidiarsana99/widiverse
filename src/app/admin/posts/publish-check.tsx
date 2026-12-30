"use client";
/** Checks an article for things that are easy to forget. They are reminders: publishing is never blocked. */
import { CircleAlert, CircleCheck, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { stripHtml, truncate } from "@/lib/utils";
import type { ImageRef } from "@/components/admin/editor-panels";
import type { PostInput } from "@/modules/content/schemas";

export type Issue = { id: string; text: string; how: string; /** Only a tip: listed, but not worth stopping for. */ tip?: boolean };

const MAX_TITLE = 60;

export function findIssues(v: PostInput, featured: ImageRef): Issue[] {
  const out: Issue[] = [];
  const html = v.content ?? "";
  const text = stripHtml(html).trim();
  if (!text && !/<(img|iframe|video)\b/i.test(html)) out.push({ id: "content", text: "Isi artikel masih kosong", how: "Tulis isinya dulu." });
  if (/\(salinan\)/i.test(v.title ?? "") || /-salinan(-\d+)?$/.test(v.slug ?? "")) out.push({ id: "copy", text: "Judul atau slug masih bertanda “salinan”", how: "Ganti judul dan alamat artikelnya." });
  if (!v.categoryIds?.length) out.push({ id: "category", text: "Belum ada kategori", how: "Pilih di panel Kategori." });
  if (!featured) out.push({ id: "image", text: "Belum ada gambar unggulan", how: "Pilih di panel Gambar unggulan. Dipakai di beranda dan saat artikel dibagikan." });
  else if (!featured.alt?.trim()) out.push({ id: "featured-alt", text: "Gambar unggulan belum punya teks alt", how: "Isi di bawah gambar, pada panel Gambar unggulan." });
  const noAlt = (html.match(/<img\b[^>]*>/gi) ?? []).filter((tag) => !/\salt\s*=\s*("[^"]*[^"\s][^"]*"|'[^']*[^'\s][^']*')/i.test(tag)).length;
  if (noAlt) out.push({ id: "content-alt", text: `${noAlt} gambar di isi artikel belum punya teks alt`, how: "Klik gambarnya, lalu tombol ALT di baris alat editor." });
  // An empty excerpt is filled from the first words of the text, which rarely makes a good description.
  const excerpt = v.excerpt?.trim() ?? "";
  if (text && !v.seo?.description?.trim() && (!excerpt || excerpt === truncate(stripHtml(html), 200))) out.push({ id: "description", text: "Belum ada deskripsi untuk Google", how: "Isi Ringkasan, atau Meta description di panel SEO." });
  const title = v.seo?.title?.trim() || v.title?.trim() || "";
  if (title.length > MAX_TITLE) out.push({ id: "title", tip: true, text: `Judul ${title.length} huruf, bisa terpotong di Google`, how: `Isi Judul SEO yang lebih pendek (maksimal ${MAX_TITLE} huruf).` });
  return out;
}

export function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length) return <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300"><CircleCheck className="size-4 shrink-0" /> Semua sudah lengkap.</p>;
  return (
    <ul className="space-y-2.5">
      {issues.map((i) => (
        <li key={i.id} className="flex gap-2 text-sm">
          {i.tip ? <Lightbulb className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />}
          <span>{i.text}<span className="block text-xs text-muted-foreground">{i.how}</span></span>
        </li>
      ))}
    </ul>
  );
}

export function PublishDialog({ open, onClose, onFix, onPublish, issues, action }: { open: boolean; onClose: () => void; onFix: () => void; onPublish: () => void; issues: Issue[]; action: string }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Periksa sebelum terbit" description="Beberapa hal belum lengkap. Artikel tetap bisa dilanjutkan.">
        <IssueList issues={issues} />
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onPublish}>Tetap {action.charAt(0).toLowerCase() + action.slice(1)}</Button>
          <Button type="button" onClick={onFix}>Lengkapi dulu</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
