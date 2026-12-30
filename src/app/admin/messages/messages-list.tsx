"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Inbox, MailOpen, Reply, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/card";
import { setMessagesStatusAction, type MessageStatus } from "@/modules/contact/actions";
import { cn } from "@/lib/utils";

type Row = { id: string; name: string; email: string; subject: string | null; message: string; ip: string | null; at: string };

export function MessagesList({ rows, status, siteName }: { rows: Row[]; status: MessageStatus; siteName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sel, setSel] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  const run = (ids: string[], action: MessageStatus | "delete", quiet = false) => start(async () => {
    if (action === "delete" && !confirm(`Hapus ${ids.length} pesan secara permanen?`)) return;
    const r = await setMessagesStatusAction(ids, action);
    if (r.ok) { if (!quiet) toast.success(r.message); setSel([]); router.refresh(); } else toast.error(r.error);
  });

  const toggleOpen = (r: Row) => {
    setOpen(open === r.id ? null : r.id);
    if (status === "new" && open !== r.id) run([r.id], "read", true);
  };

  if (!rows.length) return <EmptyState icon={<Inbox className="size-6" />} title="Tidak ada pesan" description={status === "new" ? "Pesan baru dari form kontak muncul di sini." : undefined} />;

  const mailto = (r: Row) => `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(`Re: ${r.subject || `Pesan Anda di ${siteName}`}`)}&body=${encodeURIComponent(`\n\n---\n${r.name} menulis:\n${r.message}`)}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5 text-sm">
        <Checkbox aria-label="Pilih semua" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} />
        <span className="text-muted-foreground">{sel.length ? `${sel.length} dipilih` : `${rows.length} pesan`}</span>
        {sel.length > 0 && (
          <div className="ml-auto flex flex-wrap gap-1">
            {status !== "read" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(sel, "read")}><MailOpen /> Tandai dibaca</Button>}
            {status !== "archived" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(sel, "archived")}><Archive /> Arsipkan</Button>}
            {status !== "spam" ? <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(sel, "spam")}><ShieldAlert /> Spam</Button>
              : <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(sel, "new")}><Inbox /> Bukan spam</Button>}
            <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => run(sel, "delete")}><Trash2 /> Hapus</Button>
          </div>
        )}
      </div>
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className={cn("px-4 py-3", open === r.id && "bg-muted/40")}>
            <div className="flex items-start gap-3">
              <Checkbox className="mt-1" aria-label={`Pilih pesan dari ${r.name}`} checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} />
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => toggleOpen(r)} aria-expanded={open === r.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className={cn("truncate", status === "new" && "font-semibold")}>{r.name} <span className="font-normal text-muted-foreground">&lt;{r.email}&gt;</span></span>
                  <time className="shrink-0 text-xs text-muted-foreground">{r.at}</time>
                </div>
                <p className="truncate text-sm">{r.subject || <span className="text-muted-foreground">(tanpa subjek)</span>}{open !== r.id && <span className="text-muted-foreground"> — {r.message.slice(0, 120)}</span>}</p>
              </button>
            </div>
            {open === r.id && (
              <div className="ml-7 mt-3 space-y-3">
                <p className="whitespace-pre-line rounded-lg border bg-background p-3 text-sm">{r.message}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild size="sm"><a href={mailto(r)}><Reply /> Balas lewat email</a></Button>
                  {status !== "archived" && <Button size="sm" variant="outline" disabled={pending} onClick={() => run([r.id], "archived")}><Archive /> Arsipkan</Button>}
                  {status !== "spam" && <Button size="sm" variant="outline" disabled={pending} onClick={() => run([r.id], "spam")}><ShieldAlert /> Spam</Button>}
                  <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => run([r.id], "delete")}><Trash2 /> Hapus</Button>
                  {r.ip && <span className="ml-auto text-xs text-muted-foreground">IP {r.ip}</span>}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
