"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui/card";
import { Input, Select, Switch, Textarea } from "@/components/ui/input";
import { SortableList } from "@/components/admin/sortable-list";
import { saveWidgetsAction } from "@/modules/appearance/actions";

type W = { id: string; type: string; title: string; isActive: boolean; settings: { count?: number; html?: string; blockId?: string } };
const LABELS: Record<string, string> = { search: "Pencarian", recent_posts: "Artikel terbaru", popular_posts: "Artikel populer", categories: "Daftar kategori", tags: "Awan tag", social: "Tautan media sosial", html: "HTML kustom", block: "Blok" };

export function WidgetEditor({ area, title, initial, canHtml, blocks }: { area: "sidebar" | "footer"; title: string; initial: W[]; canHtml: boolean; blocks: { id: string; name: string }[] }) {
  const [items, setItems] = useState<W[]>(initial);
  const [type, setType] = useState("recent_posts");
  const [pending, start] = useTransition();
  const update = (id: string, patch: Partial<W>) => setItems((p) => p.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <Button size="sm" disabled={pending} onClick={() => start(async () => { const r = await saveWidgetsAction(area, items as never); if (r.ok) toast.success(r.message); else toast.error(r.error); })}>{pending && <Loader2 className="animate-spin" />} Simpan</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            {Object.entries(LABELS).filter(([k]) => k !== "html" || canHtml).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
          <Button variant="outline" onClick={() => setItems((p) => [...p, { id: crypto.randomUUID(), type, title: LABELS[type], isActive: true, settings: type.endsWith("posts") ? { count: 5 } : {} }])}><Plus /> Tambah</Button>
        </div>
        {items.length === 0 ? <EmptyState title="Belum ada widget" /> : (
          <SortableList
            items={items}
            onChange={setItems}
            render={(w) => (
              <div className="space-y-2 p-3">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{LABELS[w.type] ?? w.type}</span>
                  <Input value={w.title} onChange={(e) => update(w.id, { title: e.target.value })} placeholder="Judul widget" className="h-8 flex-1" aria-label="Judul widget" />
                  <Switch checked={w.isActive} onChange={(e) => update(w.id, { isActive: e.target.checked })} aria-label="Aktif" />
                  <Button variant="ghost" size="icon" onClick={() => setItems((p) => p.filter((x) => x.id !== w.id))} aria-label="Hapus widget"><Trash2 /></Button>
                </div>
                {w.type.endsWith("posts") && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">Jumlah artikel <Input type="number" min={1} max={20} value={w.settings.count ?? 5} onChange={(e) => update(w.id, { settings: { ...w.settings, count: Number(e.target.value) } })} className="h-7 w-20" /></label>
                )}
                {w.type === "block" && (
                  <Select value={w.settings.blockId ?? ""} onChange={(e) => update(w.id, { settings: { ...w.settings, blockId: e.target.value || undefined } })}>
                    <option value="">— Pilih blok —</option>
                    {blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                )}
                {w.type === "html" && <Textarea rows={4} className="font-mono text-xs" value={w.settings.html ?? ""} disabled={!canHtml} onChange={(e) => update(w.id, { settings: { ...w.settings, html: e.target.value } })} placeholder="<p>HTML Anda…</p>" />}
              </div>
            )}
          />
        )}
      </CardContent>
    </Card>
  );
}
