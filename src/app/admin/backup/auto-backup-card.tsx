"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Switch } from "@/components/ui/input";
import type { Settings } from "@/lib/settings-schema";
import { saveSettingsAction } from "@/modules/settings/actions";

type Status = { finishedAt: string | null; lastOkAt: string | null; error: string | null; warnings: string[] } | null;

export function AutoBackupCard({ initial, timezone, status, mailReady, cronSeen, tempDir }: { initial: Settings["backup"]; timezone: string; status: Status; mailReady: boolean; cronSeen: boolean; tempDir: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<"" | "save" | "run">("");
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((s) => ({ ...s, [k]: value }));
  const when = (iso: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(iso));

  async function save() {
    setBusy("save");
    const r = await saveSettingsAction("backup", v);
    setBusy("");
    setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
    if (!r.ok) return void toast.error(r.error);
    toast.success("Pengaturan backup disimpan");
    router.refresh();
  }

  async function run() {
    setBusy("run");
    try {
      const res = await fetch("/api/backup/saved", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { name?: string; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Backup gagal.");
      toast.success(`Backup dibuat: ${body.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Backup gagal.");
    } finally {
      setBusy("");
      router.refresh();
    }
  }

  const notes = [
    ...(v.enabled && !cronSeen ? ["Cron belum berjalan sejak server terakhir dinyalakan. Backup otomatis membutuhkannya: pasang lewat Pengaturan → Tugas terjadwal (cron)."] : []),
    ...(tempDir ? ["BACKUP_DIR belum disetel, jadi backup tersimpan di dalam folder aplikasi dan bisa ikut terhapus saat deploy. Arahkan ke folder di luar aplikasi."] : []),
    ...(v.emailTo && !mailReady ? ["SMTP belum disetel, jadi salinan email tidak akan terkirim."] : []),
    ...(status?.error ? [`Percobaan terakhir gagal: ${status.error}`] : []),
    ...(status?.warnings ?? []),
  ];

  return (
    <Card className="lg:col-span-2">
      <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="size-4" /> Backup otomatis</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <label className="flex items-center justify-between gap-4 text-sm">
          <span>Buat backup terjadwal<span className="block text-xs text-muted-foreground">Disimpan di server. Backup terjadwal yang paling lama dihapus otomatis.</span></span>
          <Switch checked={v.enabled} onChange={(e) => set("enabled", e.target.checked)} />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Frekuensi" htmlFor="backup-frequency">
            <Select id="backup-frequency" value={v.frequency} onChange={(e) => set("frequency", e.target.value as typeof v.frequency)}>
              <option value="daily">Setiap hari</option>
              <option value="weekly">Setiap minggu</option>
            </Select>
          </Field>
          <Field label="Jam" htmlFor="backup-hour" hint={`Zona waktu ${timezone}`}>
            <Select id="backup-hour" value={v.hour} onChange={(e) => set("hour", Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}.00</option>)}
            </Select>
          </Field>
          <Field label="Jumlah yang disimpan" htmlFor="backup-keep" error={errors.keep?.[0]}>
            <Input id="backup-keep" type="number" min={1} max={60} value={v.keep} onChange={(e) => set("keep", Number(e.target.value))} />
          </Field>
        </div>
        <label className="flex items-center justify-between gap-4 text-sm">
          <span>Sertakan file media<span className="block text-xs text-muted-foreground">Dilewati otomatis kalau totalnya lebih dari 150 MB.</span></span>
          <Switch checked={v.includeMedia} onChange={(e) => set("includeMedia", e.target.checked)} />
        </label>
        <Field label="Kirim salinan ke email (opsional)" htmlFor="backup-email" error={errors.emailTo?.[0]} hint="Salinan data tanpa gambar, supaya ada cadangan di luar server. Isinya termasuk data pribadi, jadi pakai email yang aman.">
          <Input id="backup-email" type="email" value={v.emailTo} onChange={(e) => set("emailTo", e.target.value)} placeholder="nama@contoh.com" />
        </Field>
        {notes.map((n) => (
          <p key={n} className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> {n}</p>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={save} disabled={!!busy}>{busy === "save" ? <Loader2 className="animate-spin" /> : <Save />} Simpan</Button>
          <Button variant="outline" onClick={run} disabled={!!busy}>{busy === "run" && <Loader2 className="animate-spin" />} {busy === "run" ? "Membuat…" : "Backup sekarang"}</Button>
          <span className="text-xs text-muted-foreground">{status?.lastOkAt ? `Terakhir berhasil ${when(status.lastOkAt)}` : "Belum pernah berjalan."}</span>
        </div>
      </CardContent>
    </Card>
  );
}
