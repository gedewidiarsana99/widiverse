"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/card";
import { moderateCommentsAction, replyCommentAction } from "@/modules/comments/actions";

type Row = { id: string; authorName: string; authorEmail: string; authorUrl: string | null; content: string; createdAt: Date; status: string; postTitle: string; postSlug: string; ip: string | null; parentId: string | null };

export function CommentsList({ rows, status }: { rows: Row[]; status: string }) {
  const [sel, setSel] = useState<string[]>([]);
  const [replying, setReplying] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const act = (ids: string[], a: Parameters<typeof moderateCommentsAction>[1]) =>
    start(async () => {
      if (a === "delete" && !confirm("Hapus permanen komentar terpilih?")) return;
      const r = await moderateCommentsAction(ids, a);
      if (r.ok) { toast.success(r.message); setSel([]); router.refresh(); } else toast.error(r.error);
    });

  if (!rows.length) return <EmptyState icon={<MessageSquare />} title="Tidak ada komentar" description="Komentar di status ini akan muncul di sini." />;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
        <Checkbox aria-label="Pilih semua" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} />
        <span className="text-xs text-muted-foreground">{sel.length} dipilih</span>
        {sel.length > 0 && (
          <>
            {status !== "approved" && <Button size="sm" variant="outline" disabled={pending} onClick={() => act(sel, "approved")}>Setujui</Button>}
            {status !== "spam" && <Button size="sm" variant="outline" disabled={pending} onClick={() => act(sel, "spam")}>Spam</Button>}
            {status !== "trash" && <Button size="sm" variant="outline" disabled={pending} onClick={() => act(sel, "trash")}>Sampah</Button>}
            {(status === "trash" || status === "spam") && <Button size="sm" variant="destructive" disabled={pending} onClick={() => act(sel, "delete")}>Hapus permanen</Button>}
          </>
        )}
      </div>
      <ul className="divide-y">
        {rows.map((c) => (
          <li key={c.id} className="flex gap-3 px-4 py-4">
            <Checkbox className="mt-1" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} aria-label="Pilih komentar" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 text-sm">
                <span className="font-medium">{c.authorName}</span>
                <span className="text-xs text-muted-foreground">{c.authorEmail}{c.ip ? ` · ${c.ip}` : ""}</span>
                <span className="text-xs text-muted-foreground">· {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true, locale: localeId })}</span>
              </div>
              <p className="mt-1 whitespace-pre-line text-sm">{c.content}</p>
              <p className="mt-1 text-xs text-muted-foreground">pada <a href={`/${c.postSlug}#comments`} target="_blank" className="hover:underline">{c.postTitle}</a>{c.parentId ? " (balasan)" : ""}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                {c.status !== "approved" && <button className="text-emerald-600 hover:underline" onClick={() => act([c.id], "approved")}>Setujui</button>}
                {c.status === "approved" && <button className="text-amber-600 hover:underline" onClick={() => act([c.id], "pending")}>Tolak</button>}
                <button className="text-primary hover:underline" onClick={() => { setReplying(replying === c.id ? null : c.id); setReply(""); }}>Balas</button>
                {c.status !== "spam" && <button className="text-muted-foreground hover:underline" onClick={() => act([c.id], "spam")}>Spam</button>}
                {c.status !== "trash" ? <button className="text-destructive hover:underline" onClick={() => act([c.id], "trash")}>Sampah</button> : <button className="text-destructive hover:underline" onClick={() => act([c.id], "delete")}>Hapus permanen</button>}
              </div>
              {replying === c.id && (
                <div className="mt-3 space-y-2">
                  <Textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Tulis balasan…" autoFocus />
                  <Button size="sm" disabled={pending} onClick={() => start(async () => { const r = await replyCommentAction(c.id, reply); if (r.ok) { toast.success(r.message); setReplying(null); router.refresh(); } else toast.error(r.error); })}>Kirim balasan</Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
