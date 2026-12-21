"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Switch } from "@/components/ui/input";
import type { Settings } from "@/lib/settings-schema";
import { saveSettingsAction } from "@/modules/settings/actions";

const COMMON = ["id", "en", "ms", "jv", "su", "ban", "ar", "zh", "ja", "ko", "fr", "de", "es", "nl", "pt", "ru", "hi", "th", "vi"];
const nameOf = (c: string) => {
  try { return new Intl.DisplayNames(["id"], { type: "language" }).of(c) ?? c; } catch { return c; }
};

export function LanguagesForm({ initial, main }: { initial: Settings["languages"]; main: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [custom, setCustom] = useState("");
  const [pending, start] = useTransition();
  const add = (c: string) => { if (c && c !== main && !v.codes.includes(c)) setV({ ...v, codes: [...v.codes, c] }); };

  const save = () => start(async () => {
    const r = await saveSettingsAction("languages", v);
    if (r.ok) { toast.success("Pengaturan bahasa disimpan"); router.refresh(); } else toast.error(r.error);
  });

  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardContent className="space-y-4">
          <label className="flex items-center gap-3 text-sm"><Switch checked={v.enabled} onChange={(e) => setV({ ...v, enabled: e.target.checked })} /> Aktifkan konten multibahasa</label>
          <p className="text-sm text-muted-foreground">
            Bahasa utama: <b>{nameOf(main)} ({main})</b>, diatur di Pengaturan → Umum. Artikel tanpa pilihan bahasa dianggap memakai bahasa utama.
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Bahasa tambahan</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {v.codes.length === 0 && <p className="text-sm text-muted-foreground">Belum ada.</p>}
            {v.codes.map((c) => (
              <span key={c} className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm">
                {nameOf(c)} <code className="text-xs text-muted-foreground">{c}</code>
                <button type="button" aria-label={`Hapus ${c}`} onClick={() => setV({ ...v, codes: v.codes.filter((x) => x !== c) })}><X className="size-3.5" /></button>
              </span>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tambah dari daftar">
              <Select value="" onChange={(e) => add(e.target.value)}>
                <option value="">— Pilih bahasa —</option>
                {COMMON.filter((c) => c !== main && !v.codes.includes(c)).map((c) => <option key={c} value={c}>{nameOf(c)} ({c})</option>)}
              </Select>
            </Field>
            <Field label="Atau ketik kodenya" hint="Kode BCP 47, misalnya pt-BR">
              <div className="flex gap-2">
                <Input value={custom} onChange={(e) => setCustom(e.target.value.trim())} placeholder="pt-BR" maxLength={10} />
                <Button type="button" variant="outline" disabled={!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(custom)} onClick={() => { add(custom); setCustom(""); }}>Tambah</Button>
              </div>
            </Field>
          </div>
          <Field label="Teks pemilih bahasa" hint="Tampil di atas artikel yang punya terjemahan">
            <Input value={v.switcherLabel} onChange={(e) => setV({ ...v, switcherLabel: e.target.value })} maxLength={60} />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-1.5 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Cara kerja</p>
          <p>1. Di editor artikel atau halaman, panel <b>Bahasa</b> memilih bahasa konten dan menghubungkannya dengan versi bahasa lain.</p>
          <p>2. Tombol <b>Buat terjemahan</b> membuat draf salinan yang sudah terhubung, tinggal diterjemahkan.</p>
          <p>3. Di situs, versi yang terhubung saling ditautkan lewat pemilih bahasa dan tag <code>hreflang</code> untuk mesin pencari. Alamat (URL) tidak berubah.</p>
        </CardContent>
      </Card>
      <Button onClick={save} disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan</Button>
    </div>
  );
}
