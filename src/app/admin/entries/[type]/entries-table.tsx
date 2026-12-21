"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLink, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/admin/status-badge";
import { adminUrl } from "@/lib/admin-path";
import { deleteEntriesAction } from "@/modules/entries/actions";

type Row = { id: string; title: string; slug: string; status: string; date: string };

export function EntriesTable({ rows, typeKey, singular }: { rows: Row[]; typeKey: string; singular: string }) {
  const router = useRouter();
  const [sel, setSel] = useState<string[]>([]);
  const [pending, start] = useTransition();
  if (!rows.length) return <EmptyState title={`Belum ada ${singular.toLowerCase()}`} />;
  const remove = () => {
    if (!confirm(`Hapus ${sel.length} entri secara permanen?`)) return;
    start(async () => {
      const r = await deleteEntriesAction(sel);
      if (r.ok) { toast.success(r.message); setSel([]); router.refresh(); } else toast.error(r.error);
    });
  };
  return (
    <div>
      {sel.length > 0 && (
        <div className="flex items-center gap-2 border-b px-4 py-2 text-sm">
          <span className="text-muted-foreground">{sel.length} dipilih</span>
          <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={remove}><Trash2 /> Hapus</Button>
        </div>
      )}
      <table className="w-full text-sm">
        <thead className="border-b text-left text-xs text-muted-foreground">
          <tr>
            <th className="w-10 px-4 py-2"><Checkbox aria-label="Pilih semua" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
            <th className="py-2">Judul</th>
            <th className="py-2">Status</th>
            <th className="hidden py-2 pr-4 sm:table-cell">Tanggal</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-2.5"><Checkbox aria-label={`Pilih ${r.title}`} checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} /></td>
              <td className="py-2.5">
                <Link href={adminUrl(`/admin/entries/${typeKey}/${r.id}`)} className="font-medium hover:underline">{r.title}</Link>
                {r.status === "published" && <a href={`/${typeKey}/${r.slug}`} target="_blank" className="ml-2 inline-flex text-muted-foreground hover:text-foreground" aria-label="Lihat di situs"><ExternalLink className="size-3.5" /></a>}
              </td>
              <td className="py-2.5"><StatusBadge status={r.status} /></td>
              <td className="hidden py-2.5 pr-4 text-muted-foreground sm:table-cell">{r.date}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
