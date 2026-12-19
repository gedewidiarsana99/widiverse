"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, FileUp, Loader2, Rss, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Switch } from "@/components/ui/input";

type Summary = {
  token: string;
  blogTitle: string;
  blogUrl: string | null;
  counts: { posts: number; drafts: number; pages: number; comments: number; labels: number; images: number; alreadyImported: number };
  labels: string[];
  sample: string[];
};
type Result = { processed: number; total: number; imported: number; skipped: number; images: number; imageFailures: number; comments: number; redirects: number; done: boolean; warnings: string[] };
type Totals = Omit<Result, "processed" | "total" | "done" | "warnings"> & { warnings: string[] };

const ZERO: Totals = { imported: 0, skipped: 0, images: 0, imageFailures: 0, comments: 0, redirects: 0, warnings: [] };

export function BloggerImport({ authors, currentUserId }: { authors: { id: string; name: string }[]; currentUserId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [opts, setOpts] = useState({ labelsAs: "categories" as "categories" | "tags" | "both", downloadImages: true, importComments: true, importDrafts: false, createRedirects: true, authorId: currentUserId });
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ processed: number; total: number } | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [finished, setFinished] = useState(false);

  async function pick(f: File | undefined) {
    if (summary) void fetch(`/api/import/blogger?token=${summary.token}`, { method: "DELETE" });
    setSummary(null);
    setTotals(null);
    setFinished(false);
    setProgress(null);
    setFile(f ?? null);
    if (!f) return;
    setReading(true);
    const fd = new FormData();
    fd.append("file", f);
    const res = await fetch("/api/import/blogger", { method: "POST", body: fd });
    const body = (await res.json().catch(() => ({}))) as { summary?: Summary; error?: string };
    setReading(false);
    if (!res.ok || !body.summary) {
      setFile(null);
      toast.error(body.error ?? "File tidak bisa dibaca.");
      return;
    }
    setSummary(body.summary);
  }

  async function run() {
    if (!summary) return;
    setRunning(true);
    cancelRef.current = false;
    const sum: Totals = { ...ZERO, warnings: [] };
    let offset = 0;
    try {
      for (;;) {
        const res = await fetch("/api/import/blogger", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: summary.token, offset, options: opts }) });
        const body = (await res.json().catch(() => ({}))) as { result?: Result; error?: string };
        if (!res.ok || !body.result) throw new Error(body.error ?? "Import terhenti.");
        const r = body.result;
        for (const k of ["imported", "skipped", "images", "imageFailures", "comments", "redirects"] as const) sum[k] += r[k];
        sum.warnings.push(...r.warnings);
        setTotals({ ...sum, warnings: [...sum.warnings] });
        setProgress({ processed: r.processed, total: r.total });
        if (r.done) break;
        if (cancelRef.current) {
          toast.message("Import dihentikan. Jalankan lagi untuk melanjutkan; yang sudah masuk tidak akan diduplikasi.");
          return;
        }
        offset = r.processed;
      }
      setFinished(true);
      setSummary(null);
      setFile(null);
      toast.success("Import dari Blogger selesai");
      router.refresh();
    } catch (e) {
      toast.error(`${e instanceof Error ? e.message : "Import terhenti."} Jalankan lagi untuk melanjutkan.`);
    } finally {
      setRunning(false);
    }
  }

  const pct = progress ? Math.round((progress.processed / Math.max(1, progress.total)) * 100) : 0;
  const set = <K extends keyof typeof opts>(k: K, v: (typeof opts)[K]) => setOpts((o) => ({ ...o, [k]: v }));

  return (
    <Card className="lg:col-span-2">
      <CardHeader><CardTitle className="flex items-center gap-2"><Rss className="size-4" /> Import dari Blogger</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Pindahkan isi blog Blogger/Blogspot ke sini. Di Blogger buka <b>Setelan → Kelola blog → Cadangkan konten → Unduh</b>, lalu unggah file <code>.xml</code> itu (atau <code>feed.atom</code> dari Google Takeout). Import <b>hanya menambah</b> konten; tidak ada yang dihapus. Biarkan blog lama tetap online sampai selesai, karena gambar diunduh langsung dari Blogger.
        </p>
        <input ref={inputRef} type="file" accept=".xml,.atom,application/xml,text/xml,application/atom+xml" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        {!running && (
          <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={reading}>
            {reading ? <Loader2 className="animate-spin" /> : <FileUp />} {reading ? "Membaca file…" : file ? "Ganti file" : "Pilih file Blogger (.xml)"}
          </Button>
        )}

        {summary && (
          <div className="grid gap-5 rounded-lg border p-4 md:grid-cols-2">
            <div className="space-y-3">
              <div>
                <div className="font-semibold">{summary.blogTitle}</div>
                {summary.blogUrl && <div className="text-xs text-muted-foreground">{summary.blogUrl}</div>}
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {([["Postingan", summary.counts.posts], ["Draf", summary.counts.drafts], ["Laman", summary.counts.pages], ["Komentar", summary.counts.comments], ["Label", summary.counts.labels], ["Gambar", summary.counts.images]] as const).map(([l, n]) => (
                  <div key={l} className="flex justify-between border-b border-dashed py-1"><dt className="text-muted-foreground">{l}</dt><dd className="font-medium tabular-nums">{n}</dd></div>
                ))}
              </dl>
              {summary.counts.alreadyImported > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{summary.counts.alreadyImported} entri sudah pernah diimpor dan akan dilewati.</p>}
              {summary.sample.length > 0 && (
                <div className="text-xs text-muted-foreground">
                  Terbaru: {summary.sample.map((t) => `“${t}”`).join(", ")}
                </div>
              )}
            </div>
            <div className="space-y-3 text-sm">
              <label className="block space-y-1">
                <span>Label Blogger dijadikan</span>
                <Select value={opts.labelsAs} onChange={(e) => set("labelsAs", e.target.value as typeof opts.labelsAs)}>
                  <option value="categories">Kategori</option>
                  <option value="tags">Tag</option>
                  <option value="both">Kategori dan tag</option>
                </Select>
              </label>
              <label className="block space-y-1">
                <span>Penulis artikel</span>
                <Select value={opts.authorId} onChange={(e) => set("authorId", e.target.value)}>
                  {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </label>
              {([
                ["downloadImages", "Unduh gambar ke Media", "Gambar dipindah dari server Google ke situs ini (WebP + ukuran responsif)"],
                ["importComments", "Impor komentar", "Komentar spam tidak ikut; link di nama tetap tidak aktif"],
                ["createRedirects", "Buat redirect 301 dari URL lama", "/2024/05/judul.html → URL baru, juga halaman label. Penting untuk SEO bila memakai domain yang sama"],
                ["importDrafts", "Ikut impor draf", "Masuk sebagai draf"],
              ] as const).map(([k, label, hint]) => (
                <label key={k} className="flex items-center justify-between gap-4">
                  <span>{label}<span className="block text-xs text-muted-foreground">{hint}</span></span>
                  <Switch checked={opts[k]} onChange={(e) => set(k, e.target.checked)} />
                </label>
              ))}
            </div>
            <div className="md:col-span-2">
              <Button onClick={run} disabled={running}>{running ? <Loader2 className="animate-spin" /> : <FileUp />} {running ? "Mengimpor…" : "Mulai import"}</Button>
            </div>
          </div>
        )}

        {(running || progress) && progress && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span>{finished ? "Selesai" : running ? "Mengimpor…" : "Terhenti"} — {progress.processed} dari {progress.total} entri</span>
              {running && <Button size="sm" variant="ghost" onClick={() => (cancelRef.current = true)}><X /> Hentikan</Button>}
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        {totals && (
          <div className={`space-y-1 rounded-lg border p-3 text-sm ${finished ? "border-emerald-500/40 bg-emerald-500/5" : ""}`}>
            {finished && <div className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="size-4" /> Import selesai</div>}
            <p>{totals.imported} entri masuk · {totals.skipped} dilewati · {totals.images} gambar · {totals.comments} komentar · {totals.redirects} redirect</p>
            {totals.imageFailures > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{totals.imageFailures} gambar gagal diunduh; link aslinya tetap dipakai di artikel.</p>}
            {totals.warnings.slice(0, 10).map((w, i) => <p key={i} className="text-xs text-amber-700 dark:text-amber-300">{w}</p>)}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
