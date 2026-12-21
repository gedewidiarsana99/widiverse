"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Mail, Play, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Switch, Textarea } from "@/components/ui/input";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { adminUrl } from "@/lib/admin-path";
import type { Settings } from "@/lib/settings-schema";
import { saveSettingsAction } from "@/modules/settings/actions";
import {
  campaignFromPostAction, deleteCampaignAction, deleteSubscribersAction, importSubscribersAction, resumeCampaignAction,
  saveCampaignAction, sendCampaignAction, sendTestCampaignAction,
} from "@/modules/newsletter/actions";

type Res = { ok: boolean; error?: string; message?: string };
function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Res>, then?: () => void) => start(async () => {
    const r = await fn();
    if (!r.ok) return void toast.error(r.error);
    if (r.message) toast.success(r.message);
    then?.();
    router.refresh();
  });
  return { pending, run, router };
}

const STATUS: Record<string, { label: string; tone: "gray" | "blue" | "green" | "amber" }> = {
  draft: { label: "Draf", tone: "gray" }, sending: { label: "Mengirim", tone: "blue" }, sent: { label: "Terkirim", tone: "green" },
  active: { label: "Aktif", tone: "green" }, pending: { label: "Menunggu", tone: "amber" }, unsubscribed: { label: "Berhenti", tone: "gray" },
};
const StatusBadge = ({ s }: { s: string }) => <Badge tone={STATUS[s]?.tone ?? "gray"}>{STATUS[s]?.label ?? s}</Badge>;

type CampaignRow = { id: string; subject: string; status: string; total: number; sent: number; failed: number; running: boolean; date: string; fromPost: boolean };

export function CampaignList({ rows }: { rows: CampaignRow[] }) {
  const { pending, run, router } = useRun();
  const sending = rows.some((r) => r.status === "sending");
  // Refresh progress while something is being sent.
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [sending, router]);
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Kampanye</CardTitle>
        <Button asChild size="sm"><Link href={adminUrl("/admin/newsletter?tab=compose")}><Plus /> Kampanye baru</Link></Button>
      </CardHeader>
      {rows.length === 0 ? <EmptyState icon={<Mail className="size-6" />} title="Belum ada kampanye" description="Artikel yang baru terbit dikirim otomatis (bisa dimatikan di Pengaturan). Anda juga bisa menulis kampanye sendiri." /> : (
        <ul className="divide-y">
          {rows.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {c.status === "draft" ? <Link className="hover:underline" href={adminUrl(`/admin/newsletter?tab=compose&id=${c.id}`)}>{c.subject}</Link> : c.subject}
                  {c.fromPost && <span className="ml-2 text-xs text-muted-foreground">(artikel)</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {c.date}
                  {c.status !== "draft" && <> · {c.sent.toLocaleString("id-ID")}/{c.total.toLocaleString("id-ID")} terkirim{c.failed ? `, ${c.failed} gagal` : ""}</>}
                </p>
                {c.status === "sending" && <div className="mt-1.5 h-1.5 w-full max-w-sm overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${c.total ? ((c.sent + c.failed) / c.total) * 100 : 0}%` }} /></div>}
              </div>
              <StatusBadge s={c.status} />
              {c.status === "sending" && !c.running && <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => resumeCampaignAction(c.id))}><Play /> Lanjutkan</Button>}
              {!c.running && c.status !== "sending" && <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => confirm(`Hapus kampanye “${c.subject}”?`) && run(() => deleteCampaignAction(c.id))}><Trash2 /></Button>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function CampaignComposer({ initial, active, posts }: { initial: { id: string; subject: string; content: string } | null; active: number; posts: { id: string; title: string }[] }) {
  const { pending, run, router } = useRun();
  const [v, setV] = useState({ id: initial?.id, subject: initial?.subject ?? "", content: initial?.content ?? "" });
  const save = async () => {
    const r = await saveCampaignAction(v);
    if (r.ok && !v.id) { setV((x) => ({ ...x, id: r.data!.id })); router.replace(adminUrl(`/admin/newsletter?tab=compose&id=${r.data!.id}`)); }
    return r;
  };
  const saveThen = (next: (id: string) => Promise<Res>) => async (): Promise<Res> => {
    const r = await save();
    if (!r.ok) return r;
    return next(r.data!.id);
  };
  return (
    <div className="space-y-4">
      {!initial && posts.length > 0 && (
        <Card>
          <CardContent className="flex flex-wrap items-end gap-2">
            <Field label="Mulai dari artikel (opsional)">
              <Select defaultValue="" onChange={(e) => e.target.value && run(async () => {
                const r = await campaignFromPostAction(e.target.value);
                if (r.ok) router.push(adminUrl(`/admin/newsletter?tab=compose&id=${r.data!.id}`));
                return r;
              })}>
                <option value="">— Pilih artikel —</option>
                {posts.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </Select>
            </Field>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardContent className="space-y-4">
          <Field label="Subjek email"><Input value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} maxLength={200} placeholder="Kabar terbaru minggu ini" /></Field>
        </CardContent>
      </Card>
      <RichTextEditor value={v.content} onChange={(content) => setV((x) => ({ ...x, content }))} placeholder="Tulis isi newsletter…" />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={pending} onClick={() => run(save)}>Simpan draf</Button>
        <Button variant="outline" disabled={pending} onClick={() => run(saveThen(sendTestCampaignAction))}><Mail /> Kirim uji ke saya</Button>
        <Button disabled={pending || !active} onClick={() => confirm(`Kirim “${v.subject}” ke ${active} pelanggan aktif? Tidak bisa dibatalkan.`) && run(saveThen(sendCampaignAction), () => router.push(adminUrl("/admin/newsletter")))}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />} Kirim ke {active.toLocaleString("id-ID")} pelanggan
        </Button>
      </div>
    </div>
  );
}

export function SubscribersTable({ rows }: { rows: { id: string; email: string; status: string; date: string }[] }) {
  const { pending, run } = useRun();
  const [sel, setSel] = useState<string[]>([]);
  if (!rows.length) return <EmptyState title="Belum ada pelanggan" />;
  return (
    <div>
      {sel.length > 0 && (
        <div className="flex items-center gap-2 border-b px-4 py-2 text-sm">
          <span className="text-muted-foreground">{sel.length} dipilih</span>
          <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => confirm(`Hapus ${sel.length} pelanggan secara permanen?`) && run(() => deleteSubscribersAction(sel), () => setSel([]))}><Trash2 /> Hapus</Button>
        </div>
      )}
      <table className="w-full text-sm">
        <thead className="border-b text-left text-xs text-muted-foreground">
          <tr>
            <th className="w-10 px-4 py-2"><Checkbox aria-label="Pilih semua" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
            <th className="py-2">Email</th><th className="py-2">Status</th><th className="hidden py-2 pr-4 sm:table-cell">Terdaftar</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-2"><Checkbox aria-label={`Pilih ${r.email}`} checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} /></td>
              <td className="py-2">{r.email}</td>
              <td className="py-2"><StatusBadge s={r.status} /></td>
              <td className="hidden py-2 pr-4 text-muted-foreground sm:table-cell">{r.date}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ImportSubscribers() {
  const { pending, run } = useRun();
  const [raw, setRaw] = useState("");
  return (
    <Card>
      <CardHeader><CardTitle>Impor pelanggan</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">Tempel daftar email (satu per baris atau dipisah koma). Email langsung aktif tanpa konfirmasi, jadi impor hanya orang yang memang sudah setuju menerima newsletter Anda.</p>
        <Textarea rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} className="font-mono text-xs" placeholder={"satu@contoh.com\ndua@contoh.com"} />
        <Button variant="outline" disabled={pending || !raw.trim()} onClick={() => run(() => importSubscribersAction(raw), () => setRaw(""))}>Impor</Button>
      </CardContent>
    </Card>
  );
}

export function NewsletterSettingsForm({ initial }: { initial: Settings["newsletter"] }) {
  const { pending, run } = useRun();
  const [v, setV] = useState(initial);
  return (
    <Card className="max-w-2xl">
      <CardContent className="space-y-4">
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.enabled} onChange={(e) => setV({ ...v, enabled: e.target.checked })} /> Aktifkan newsletter (form berlangganan tampil di situs, juga di /newsletter)</label>
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.sendOnPublish} onChange={(e) => setV({ ...v, sendOnPublish: e.target.checked })} /> Kirim otomatis saat artikel pertama kali diterbitkan</label>
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.formAfterPost} onChange={(e) => setV({ ...v, formAfterPost: e.target.checked })} /> Tampilkan form berlangganan di bawah setiap artikel</label>
        <Field label="Judul form"><Input value={v.formTitle} onChange={(e) => setV({ ...v, formTitle: e.target.value })} maxLength={100} /></Field>
        <Field label="Teks form"><Textarea rows={2} value={v.formText} onChange={(e) => setV({ ...v, formText: e.target.value })} maxLength={300} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email per gelombang" hint="Sesuaikan dengan batas SMTP hosting Anda"><Input type="number" min={1} max={200} value={v.batchSize} onChange={(e) => setV({ ...v, batchSize: Number(e.target.value) })} /></Field>
          <Field label="Jeda antar gelombang (detik)"><Input type="number" min={0} max={600} value={v.batchDelaySeconds} onChange={(e) => setV({ ...v, batchDelaySeconds: Number(e.target.value) })} /></Field>
        </div>
        <p className="text-xs text-muted-foreground">Contoh: 20 email per gelombang dengan jeda 15 detik ≈ 4.800 email per jam. Banyak hosting membatasi 100–500 email per jam; cek batas SMTP Anda.</p>
        <Button disabled={pending} onClick={() => run(() => saveSettingsAction("newsletter", v))}>{pending && <Loader2 className="animate-spin" />} Simpan</Button>
      </CardContent>
    </Card>
  );
}
