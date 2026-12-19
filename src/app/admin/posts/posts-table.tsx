"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { ExternalLink, FileText, MessageSquare, Eye } from "lucide-react";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Checkbox, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/admin/status-badge";
import { postPath, type PermalinkStructure } from "@/lib/permalink";
import { bulkStatusAction, deletePostsPermanentlyAction, restorePostsAction, trashPostsAction } from "@/modules/content/post-actions";
import { adminUrl } from "@/lib/admin-path";

type Row = { id: string; title: string; slug: string; status: string; publishedAt: Date | null; updatedAt: Date; viewCount: number; authorName: string; comments: number; categories: string[] };

export function PostsTable({ rows, trash, canPublish, permalink }: { rows: Row[]; trash: boolean; canPublish: boolean; permalink: PermalinkStructure }) {
  const [sel, setSel] = useState<string[]>([]);
  const [action, setAction] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  const run = () => {
    if (!action || !sel.length) return;
    if (action === "delete" && !confirm(`Hapus permanen ${sel.length} artikel? Tindakan ini tidak dapat dibatalkan.`)) return;
    start(async () => {
      const r =
        action === "trash" ? await trashPostsAction(sel) :
        action === "restore" ? await restorePostsAction(sel) :
        action === "delete" ? await deletePostsPermanentlyAction(sel) :
        await bulkStatusAction(sel, action as "draft" | "published");
      if (r.ok) { toast.success(r.message); setSel([]); router.refresh(); } else toast.error(r.error);
    });
  };

  if (!rows.length) return <EmptyState icon={<FileText />} title="Tidak ada artikel" description="Belum ada artikel yang cocok dengan filter ini." action={<Button asChild><Link href={adminUrl("/admin/posts/new")}>Tulis artikel</Link></Button>} />;

  return (
    <>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Select value={action} onChange={(e) => setAction(e.target.value)} className="h-8 w-48 text-xs">
          <option value="">Tindakan massal</option>
          {trash ? (
            <>
              <option value="restore">Pulihkan</option>
              <option value="delete">Hapus permanen</option>
            </>
          ) : (
            <>
              {canPublish && <option value="published">Terbitkan</option>}
              <option value="draft">Jadikan draf</option>
              <option value="trash">Pindahkan ke sampah</option>
            </>
          )}
        </Select>
        <Button size="sm" variant="outline" disabled={!action || !sel.length || pending} onClick={run}>Terapkan</Button>
        {sel.length > 0 && <span className="text-xs text-muted-foreground">{sel.length} dipilih</span>}
      </div>
      <Table>
        <THead>
          <tr>
            <TH className="w-10"><Checkbox aria-label="Pilih semua" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></TH>
            <TH>Judul</TH>
            <TH className="hidden md:table-cell">Penulis</TH>
            <TH className="hidden lg:table-cell">Kategori</TH>
            <TH className="hidden sm:table-cell"><MessageSquare className="size-3.5" /></TH>
            <TH className="hidden sm:table-cell"><Eye className="size-3.5" /></TH>
            <TH>Tanggal</TH>
          </tr>
        </THead>
        <TBody>
          {rows.map((r) => (
            <TR key={r.id} className="group">
              <TD><Checkbox aria-label={`Pilih ${r.title}`} checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} /></TD>
              <TD className="max-w-md">
                <Link href={adminUrl(`/admin/posts/${r.id}`)} className="font-medium hover:text-primary">{r.title || "(tanpa judul)"}</Link>
                <div className="mt-1 flex items-center gap-2">
                  <StatusBadge status={r.status} />
                  <span className="hidden gap-2 text-xs text-muted-foreground group-hover:flex">
                    <Link href={adminUrl(`/admin/posts/${r.id}`)} className="hover:text-foreground">Edit</Link>·
                    <Link href={`/preview/post/${r.id}`} target="_blank" className="hover:text-foreground">Pratinjau</Link>
                    {r.status === "published" && (<>·<Link href={postPath(r, permalink)} target="_blank" className="inline-flex items-center gap-0.5 hover:text-foreground">Lihat <ExternalLink className="size-3" /></Link></>)}
                  </span>
                </div>
              </TD>
              <TD className="hidden text-muted-foreground md:table-cell">{r.authorName}</TD>
              <TD className="hidden text-muted-foreground lg:table-cell">{r.categories.join(", ") || "—"}</TD>
              <TD className="hidden text-muted-foreground sm:table-cell">{r.comments}</TD>
              <TD className="hidden text-muted-foreground sm:table-cell">{r.viewCount}</TD>
              <TD className="whitespace-nowrap text-xs text-muted-foreground">
                {r.publishedAt ? format(new Date(r.publishedAt), "d MMM yyyy, HH:mm", { locale: localeId }) : <>Diubah {format(new Date(r.updatedAt), "d MMM yyyy", { locale: localeId })}</>}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </>
  );
}
