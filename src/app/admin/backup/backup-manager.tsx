"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { AlertTriangle, Download, FileArchive, Loader2, RotateCcw, ShieldCheck, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Switch } from "@/components/ui/input";

type Saved = { name: string; size: number; createdAt: string };
type Summary = { createdAt: string; site: { name: string; slug: string }; counts: Record<string, number>; files: number };
type Report = { counts: Record<string, number>; files: number; createdUsers: string[]; safetyBackup: string | null; warnings: string[] };

const LABELS: Record<string, string> = {
  posts: "Artikel", pages: "Halaman", media: "Media", categories: "Kategori", tags: "Tag", comments: "Komentar", postRevisions: "Revisi",
  menus: "Menu", menuItems: "Item menu", widgets: "Widget", redirects: "Redirect", siteSettings: "Grup pengaturan", themeSettings: "Pengaturan tema", authors: "Penulis",
};
const SHOWN = ["posts", "pages", "media", "categories", "tags", "comments", "postRevisions", "menus", "widgets", "redirects", "authors"];
const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const when = (s: string) => format(new Date(s), "d MMM yyyy, HH:mm", { locale: localeId });

function Counts({ counts, files }: { counts: Record<string, number>; files?: number }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
      {SHOWN.filter((k) => k in counts).map((k) => (
        <div key={k} className="flex justify-between gap-2 border-b border-dashed py-1">
          <dt className="text-muted-foreground">{LABELS[k] ?? k}</dt>
          <dd className="font-medium tabular-nums">{counts[k]}</dd>
        </div>
      ))}
      {files !== undefined && (
        <div className="flex justify-between gap-2 border-b border-dashed py-1">
          <dt className="text-muted-foreground">File</dt>
          <dd className="font-medium tabular-nums">{files}</dd>
        </div>
      )}
    </dl>
  );
}

export function BackupManager({ siteName, stats, saved, auto, children }: { siteName: string; stats: [string, number][]; saved: Saved[]; auto?: React.ReactNode; children?: React.ReactNode }) {
  const router = useRouter();
  const [withMedia, setWithMedia] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function download() {
    setDownloading(true);
    try {
      const res = await fetch(`/api/backup/download?media=${withMedia ? 1 : 0}`);
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Gagal membuat backup.");
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "backup.zip";
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success(`Backup diunduh: ${name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal membuat backup.");
    } finally {
      setDownloading(false);
    }
  }

  async function pick(f: File | undefined) {
    setReport(null);
    setSummary(null);
    setConfirm("");
    setFile(f ?? null);
    if (!f) return;
    setChecking(true);
    const fd = new FormData();
    fd.append("file", f);
    fd.append("dryRun", "1");
    const res = await fetch("/api/backup/restore", { method: "POST", body: fd });
    const body = (await res.json().catch(() => ({}))) as { manifest?: Summary; error?: string };
    setChecking(false);
    if (!res.ok || !body.manifest) {
      setFile(null);
      toast.error(body.error ?? "File backup tidak valid.");
      return;
    }
    setSummary(body.manifest);
  }

  async function restore() {
    if (!file) return;
    setRestoring(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("confirm", confirm);
      const res = await fetch("/api/backup/restore", { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as { report?: Report; error?: string };
      if (!res.ok || !body.report) throw new Error(body.error ?? "Restore gagal.");
      setReport(body.report);
      setFile(null);
      setSummary(null);
      setConfirm("");
      toast.success("Backup berhasil dipulihkan");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Restore gagal.");
    } finally {
      setRestoring(false);
    }
  }

  async function removeSaved(name: string) {
    if (!confirm_(`Hapus backup ${name} dari server?`)) return;
    await fetch(`/api/backup/saved?name=${encodeURIComponent(name)}`, { method: "DELETE" });
    router.refresh();
  }
  const confirm_ = (m: string) => window.confirm(m);

  return (
    <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
      {auto}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Download className="size-4" /> Buat backup</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Satu file ZIP berisi semua artikel, halaman, revisi, kategori, tag, media, komentar, menu, widget, pengaturan, pengaturan tema, redirect, statistik, dan data penulis. Kata sandi tidak ikut disimpan.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {stats.map(([label, n]) => (
              <div key={label} className="rounded-lg border p-2 text-center">
                <div className="text-lg font-semibold tabular-nums">{n}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            ))}
          </div>
          <label className="flex items-center justify-between gap-4 text-sm">
            <span>Sertakan file media<span className="block text-xs text-muted-foreground">Gambar, dokumen, avatar, logo. Matikan untuk backup data saja (lebih kecil).</span></span>
            <Switch checked={withMedia} onChange={(e) => setWithMedia(e.target.checked)} />
          </label>
          <Button onClick={download} disabled={downloading}>
            {downloading ? <Loader2 className="animate-spin" /> : <Download />} {downloading ? "Menyiapkan…" : "Unduh backup"}
          </Button>
          <p className="flex gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" /> File backup berisi data pribadi (email penulis dan komentator). Simpan di tempat aman dan jangan dibagikan.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><RotateCcw className="size-4" /> Pulihkan (restore)</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>Restore <b>mengganti seluruh isi</b> website <b>{siteName}</b> dengan isi backup. Sebelum mengganti, salinan kondisi saat ini disimpan otomatis di server.</span>
          </p>
          <input ref={inputRef} type="file" accept=".zip,application/zip" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={checking || restoring}>
            {checking ? <Loader2 className="animate-spin" /> : <Upload />} {file ? "Ganti file" : "Pilih file backup (.zip)"}
          </Button>
          {file && summary && (
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-start gap-2 text-sm">
                <FileArchive className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div>
                  <div className="font-medium">{file.name} <span className="text-muted-foreground">({size(file.size)})</span></div>
                  <div className="text-xs text-muted-foreground">Dari situs “{summary.site.name}” · dibuat {when(summary.createdAt)}</div>
                </div>
              </div>
              <Counts counts={summary.counts} files={summary.files} />
              <label className="block space-y-1 text-sm">
                <span>Ketik <b>PULIHKAN</b> untuk melanjutkan</span>
                <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="PULIHKAN" autoComplete="off" />
              </label>
              <Button variant="destructive" onClick={restore} disabled={confirm !== "PULIHKAN" || restoring}>
                {restoring ? <Loader2 className="animate-spin" /> : <RotateCcw />} {restoring ? "Memulihkan…" : "Pulihkan sekarang"}
              </Button>
            </div>
          )}
          {report && (
            <div className="space-y-2 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">
              <div className="font-medium text-emerald-700 dark:text-emerald-300">Restore selesai</div>
              <Counts counts={report.counts} files={report.files} />
              {report.createdUsers.length > 0 && (
                <p className="text-xs text-muted-foreground">Akun penulis baru (belum bisa login sampai kata sandinya diatur di menu Pengguna): {report.createdUsers.join(", ")}</p>
              )}
              {report.safetyBackup && <p className="text-xs text-muted-foreground">Kondisi sebelum restore disimpan sebagai {report.safetyBackup}.</p>}
              {report.warnings.map((w) => <p key={w} className="text-xs text-amber-700 dark:text-amber-300">{w}</p>)}
            </div>
          )}
        </CardContent>
      </Card>

      {children}

      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Backup tersimpan di server</CardTitle></CardHeader>
        <CardContent>
          {saved.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada. Backup terjadwal dan salinan sebelum restore akan muncul di sini.</p>
          ) : (
            <ul className="divide-y text-sm">
              {saved.map((s) => (
                <li key={s.name} className="flex flex-wrap items-center gap-3 py-2">
                  <FileArchive className="size-4 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                  <span className="text-xs text-muted-foreground">{size(s.size)} · {when(s.createdAt)}</span>
                  <Button asChild size="sm" variant="outline"><a href={`/api/backup/saved?name=${encodeURIComponent(s.name)}`}><Download /> Unduh</a></Button>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeSaved(s.name)} aria-label={`Hapus ${s.name}`}><Trash2 /></Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
