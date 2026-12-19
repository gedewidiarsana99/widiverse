"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, Pencil, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardHeader, CardTitle, EmptyState } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { deleteRedirectAction, saveRedirectAction } from "@/modules/seo/actions";

type R = { id: string; source: string; destination: string; statusCode: number; hits: number };

export function RedirectsManager({ rows }: { rows: R[] }) {
  const empty = { id: undefined as string | undefined, source: "", destination: "", statusCode: 301 };
  const [f, setF] = useState(empty);
  const [pending, start] = useTransition();
  const router = useRouter();
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => { const r = await saveRedirectAction(f); if (r.ok) { toast.success(r.message); setF(empty); router.refresh(); } else toast.error(r.error); });
  };
  return (
    <Card>
      <CardHeader><CardTitle>Redirect Manager</CardTitle></CardHeader>
      <form onSubmit={save} className="grid gap-2 border-b p-4 md:grid-cols-[1fr_auto_1fr_120px_auto] md:items-center">
        <Input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="/url-lama" aria-label="Sumber" />
        <ArrowRight className="hidden size-4 text-muted-foreground md:block" />
        <Input value={f.destination} onChange={(e) => setF({ ...f, destination: e.target.value })} placeholder="/url-baru atau https://…" aria-label="Tujuan" />
        <Select value={f.statusCode} onChange={(e) => setF({ ...f, statusCode: Number(e.target.value) })} aria-label="Tipe"><option value={301}>301 Permanen</option><option value={302}>302 Sementara</option></Select>
        <div className="flex gap-2"><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}{f.id ? "Perbarui" : "Tambah"}</Button>{f.id && <Button type="button" variant="outline" onClick={() => setF(empty)}>Batal</Button>}</div>
      </form>
      {rows.length === 0 ? <EmptyState title="Belum ada redirect" description="Redirect diterapkan saat URL sumber tidak lagi memiliki konten." /> : (
        <Table>
          <THead><tr><TH>Sumber</TH><TH>Tujuan</TH><TH>Tipe</TH><TH>Hit</TH><TH /></tr></THead>
          <TBody>{rows.map((r) => (
            <TR key={r.id}>
              <TD className="font-mono text-xs">{r.source}</TD>
              <TD className="max-w-xs truncate font-mono text-xs">{r.destination}</TD>
              <TD><Badge tone={r.statusCode === 301 ? "blue" : "amber"}>{r.statusCode}</Badge></TD>
              <TD>{r.hits}</TD>
              <TD className="whitespace-nowrap text-right">
                <Button variant="ghost" size="icon" onClick={() => setF({ id: r.id, source: r.source, destination: r.destination, statusCode: r.statusCode })} aria-label="Edit"><Pencil /></Button>
                <Button variant="ghost" size="icon" onClick={() => start(async () => { const x = await deleteRedirectAction(r.id); if (x.ok) router.refresh(); })} aria-label="Hapus"><Trash2 /></Button>
              </TD>
            </TR>))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
