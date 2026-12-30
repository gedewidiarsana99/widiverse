"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { addPostNoteAction, deletePostNoteAction } from "@/modules/content/note-actions";

export type EditorialNote = { id: string; body: string; createdAt: Date; userId: string | null; userName: string | null };

const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });

/** Internal notes thread for the editorial team (author, co-authors, reviewer, editors). */
export function EditorialNotes({ postId, notes, currentUserId, canDeleteAny }: { postId: string; notes: EditorialNote[]; currentUserId: string; canDeleteAny: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, start] = useTransition();

  const add = () => start(async () => {
    const r = await addPostNoteAction(postId, text);
    if (r.ok) { setText(""); router.refresh(); } else toast.error(r.error);
  });
  const remove = (id: string) => start(async () => {
    if (!confirm("Hapus catatan ini?")) return;
    const r = await deletePostNoteAction(id);
    if (r.ok) router.refresh(); else toast.error(r.error);
  });

  return (
    <div className="space-y-3">
      {notes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada catatan. Catatan hanya terlihat oleh tim di dashboard, tidak tampil di situs.</p>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {notes.map((n) => (
            <li key={n.id} className="rounded-lg bg-muted/60 p-2.5 text-sm">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span><span className="font-medium text-foreground">{n.userName ?? "Pengguna dihapus"}</span> · {fmt.format(new Date(n.createdAt))}</span>
                {(n.userId === currentUserId || canDeleteAny) && (
                  <button type="button" onClick={() => remove(n.id)} disabled={pending} aria-label="Hapus catatan" className="hover:text-destructive"><Trash2 className="size-3.5" /></button>
                )}
              </div>
              <p className="whitespace-pre-line">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
      <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Tulis catatan untuk tim…" maxLength={3000} />
      <Button type="button" size="sm" variant="outline" className="w-full" disabled={pending || !text.trim()} onClick={add}>
        {pending && <Loader2 className="animate-spin" />} Tambah catatan
      </Button>
    </div>
  );
}
