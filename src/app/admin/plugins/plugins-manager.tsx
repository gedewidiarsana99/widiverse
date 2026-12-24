"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUp, BookOpen, Copy, ExternalLink, Gauge, ListTree, Loader2, Share2, ZoomIn, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox, Field, Input, Switch } from "@/components/ui/input";
import { PLUGINS, SHARE_NETWORKS, type PluginKey } from "@/lib/plugins";
import type { Settings } from "@/lib/settings-schema";
import { saveSettingsAction } from "@/modules/settings/actions";

const ICONS: Record<string, LucideIcon> = { ListTree, BookOpen, Share2, ExternalLink, Gauge, Copy, ArrowUp, ZoomIn };
type P = Settings["plugins"];

export function PluginsManager({ initial }: { initial: P }) {
  const router = useRouter();
  const [v, setV] = useState<P>(initial);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);

  const save = () => start(async () => {
    const r = await saveSettingsAction("plugins", v);
    if (r.ok) { toast.success("Plugin disimpan"); router.refresh(); } else toast.error(r.error);
  });

  const options = (key: PluginKey) => {
    if (key === "toc") return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Judul"><Input value={v.tocTitle} onChange={(e) => setV({ ...v, tocTitle: e.target.value })} maxLength={60} /></Field>
        <Field label="Tampil jika subjudul minimal"><Input type="number" min={2} max={10} value={v.tocMinHeadings} onChange={(e) => setV({ ...v, tocMinHeadings: Number(e.target.value) })} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><Checkbox checked={v.tocOnPages} onChange={(e) => setV({ ...v, tocOnPages: e.target.checked })} /> Tampilkan juga di halaman statis</label>
        <p className="text-xs text-muted-foreground sm:col-span-2">Tema Tekno sudah punya daftar isi di samping artikel, jadi plugin ini tidak menambah daftar isi kedua di tema itu.</p>
      </div>
    );
    if (key === "readAlso") return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Judul"><Input value={v.readAlsoTitle} onChange={(e) => setV({ ...v, readAlsoTitle: e.target.value })} maxLength={60} /></Field>
        <Field label="Jumlah artikel"><Input type="number" min={1} max={10} value={v.readAlsoCount} onChange={(e) => setV({ ...v, readAlsoCount: Number(e.target.value) })} /></Field>
        <p className="text-xs text-muted-foreground sm:col-span-2">Hanya artikel dari kategori yang sama, terbaru lebih dulu. Artikel tanpa kategori tidak menampilkannya.</p>
      </div>
    );
    if (key === "share") return (
      <div className="space-y-3">
        <Field label="Teks di atas tombol"><Input value={v.shareLabel} onChange={(e) => setV({ ...v, shareLabel: e.target.value })} maxLength={60} /></Field>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {(Object.keys(SHARE_NETWORKS) as (keyof typeof SHARE_NETWORKS)[]).map((n) => (
            <label key={n} className="flex items-center gap-2 text-sm">
              <Checkbox checked={v.shareNetworks.includes(n)} onChange={(e) => setV({ ...v, shareNetworks: e.target.checked ? [...v.shareNetworks, n] : v.shareNetworks.filter((x) => x !== n) })} />
              {SHARE_NETWORKS[n]}
            </label>
          ))}
        </div>
      </div>
    );
    return null;
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {PLUGINS.map((p) => {
          const Icon = ICONS[p.icon] ?? ListTree;
          const on = v[p.key];
          const opts = on ? options(p.key) : null;
          return (
            <Card key={p.key} className={on ? "border-primary/40" : undefined}>
              <CardContent className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-muted p-2"><Icon className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-sm text-muted-foreground">{p.description}</p>
                  </div>
                  <Switch aria-label={`Aktifkan ${p.name}`} checked={on} onChange={(e) => setV({ ...v, [p.key]: e.target.checked })} />
                </div>
                {opts && <div className="border-t pt-3">{opts}</div>}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <div className="sticky bottom-4 flex justify-end">
        <Button onClick={save} disabled={pending || !dirty} className="shadow-lg">{pending && <Loader2 className="animate-spin" />} Simpan perubahan</Button>
      </div>
    </div>
  );
}
