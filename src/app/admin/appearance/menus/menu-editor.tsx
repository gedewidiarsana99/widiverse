"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import { SortableList } from "@/components/admin/sortable-list";
import { createMenuAction, deleteMenuAction, saveMenuAction } from "@/modules/appearance/actions";
import { adminUrl } from "@/lib/admin-path";

type Item = { id: string; parentId: string | null; label: string; url: string; openInNewTab: boolean };
const tmpId = () => `new-${Math.random().toString(36).slice(2, 9)}`;

export function MenuEditor({ menus, current, initialItems, pages, categories }: { menus: { id: string; name: string; location: string | null }[]; current: { id: string; name: string; location: string | null } | null; initialItems: Item[]; pages: { title: string; slug: string }[]; categories: { name: string; slug: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [items, setItems] = useState<Item[]>(initialItems);
  const [name, setName] = useState(current?.name ?? "");
  const [location, setLocation] = useState(current?.location ?? "");
  const [custom, setCustom] = useState({ label: "", url: "" });
  const [newMenu, setNewMenu] = useState("");

  const add = (label: string, url: string) => setItems((p) => [...p, { id: tmpId(), parentId: null, label, url, openInNewTab: false }]);
  const update = (id: string, patch: Partial<Item>) => setItems((p) => p.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const remove = (id: string) => setItems((p) => p.filter((i) => i.id !== id).map((i) => (i.parentId === id ? { ...i, parentId: null } : i)));
  // Indent: becomes child of the nearest previous top-level item (2 levels max).
  const indent = (idx: number) => {
    const prev = items.slice(0, idx).reverse().find((i) => !i.parentId);
    if (prev) update(items[idx].id, { parentId: prev.id });
  };
  // Keep children right after their parents so the saved order is valid.
  const normalize = (list: Item[]) => {
    const out: Item[] = [];
    for (const it of list.filter((i) => !i.parentId || !list.some((p) => p.id === i.parentId))) {
      out.push({ ...it, parentId: it.parentId && list.some((p) => p.id === it.parentId) ? it.parentId : null });
      out.push(...list.filter((c) => c.parentId === it.id));
    }
    return out;
  };

  const save = () =>
    start(async () => {
      if (!current) return;
      const r = await saveMenuAction(current.id, { name, location: location || null, items: normalize(items) });
      if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Menu</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {menus.length > 0 && (
              <Select value={current?.id} onChange={(e) => router.push(adminUrl(`/admin/appearance/menus?menu=${e.target.value}`))}>
                {menus.map((m) => <option key={m.id} value={m.id}>{m.name}{m.location ? ` (${m.location})` : ""}</option>)}
              </Select>
            )}
            <div className="flex gap-2">
              <Input value={newMenu} onChange={(e) => setNewMenu(e.target.value)} placeholder="Nama menu baru" />
              <Button type="button" variant="outline" size="icon" disabled={!newMenu.trim() || pending} aria-label="Buat menu" onClick={() => start(async () => { const r = await createMenuAction(newMenu, null); if (r.ok) { setNewMenu(""); router.push(adminUrl(`/admin/appearance/menus?menu=${r.data!.id}`)); router.refresh(); } else toast.error(r.error); })}><Plus /></Button>
            </div>
          </CardContent>
        </Card>
        {current && (
          <>
            <Card>
              <CardHeader><CardTitle>Halaman</CardTitle></CardHeader>
              <CardContent className="max-h-48 space-y-1 overflow-y-auto">
                {pages.map((p) => <button key={p.slug} type="button" onClick={() => add(p.title, `/${p.slug}`)} className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-sm hover:bg-muted">{p.title}<Plus className="size-3.5 text-muted-foreground" /></button>)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Kategori</CardTitle></CardHeader>
              <CardContent className="max-h-48 space-y-1 overflow-y-auto">
                {categories.map((c) => <button key={c.slug} type="button" onClick={() => add(c.name, `/category/${c.slug}`)} className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-sm hover:bg-muted">{c.name}<Plus className="size-3.5 text-muted-foreground" /></button>)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Tautan kustom</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <Input value={custom.label} onChange={(e) => setCustom({ ...custom, label: e.target.value })} placeholder="Label" />
                <Input value={custom.url} onChange={(e) => setCustom({ ...custom, url: e.target.value })} placeholder="https:// atau /path" />
                <Button type="button" variant="outline" size="sm" disabled={!custom.label || !custom.url} onClick={() => { add(custom.label, custom.url); setCustom({ label: "", url: "" }); }}><Plus /> Tambahkan</Button>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {current ? (
        <Card>
          <CardHeader className="flex-wrap">
            <div className="flex flex-wrap items-center gap-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8 w-52" aria-label="Nama menu" />
              <Select value={location} onChange={(e) => setLocation(e.target.value)} className="h-8 w-44" aria-label="Lokasi menu">
                <option value="">Tanpa lokasi</option>
                <option value="header">Header (navigasi utama)</option>
                <option value="footer">Footer</option>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => confirm("Hapus menu ini?") && start(async () => { await deleteMenuAction(current.id); router.push(adminUrl("/admin/appearance/menus")); router.refresh(); })}><Trash2 /></Button>
              <Button type="button" size="sm" onClick={save} disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan Menu</Button>
            </div>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <EmptyState title="Menu kosong" description="Tambahkan halaman, kategori, atau tautan kustom dari panel kiri." />
            ) : (
              <SortableList
                items={items}
                onChange={setItems}
                render={(it, idx) => (
                  <div className={`grid gap-2 p-2 sm:grid-cols-[1fr_1fr_auto] sm:items-center ${it.parentId ? "ml-8 border-l-2 border-primary/40 pl-3" : ""}`}>
                    <Input value={it.label} onChange={(e) => update(it.id, { label: e.target.value })} className="h-8" aria-label="Label" />
                    <Input value={it.url} onChange={(e) => update(it.id, { url: e.target.value })} className="h-8 font-mono text-xs" aria-label="URL" />
                    <div className="flex items-center gap-1">
                      <label className="flex items-center gap-1 px-1 text-xs text-muted-foreground" title="Buka di tab baru"><Checkbox checked={it.openInNewTab} onChange={(e) => update(it.id, { openInNewTab: e.target.checked })} /> Tab baru</label>
                      {it.parentId ? (
                        <Button type="button" variant="ghost" size="icon" onClick={() => update(it.id, { parentId: null })} aria-label="Jadikan item utama"><ChevronLeft /></Button>
                      ) : (
                        <Button type="button" variant="ghost" size="icon" disabled={idx === 0 || items.some((c) => c.parentId === it.id)} onClick={() => indent(idx)} aria-label="Jadikan sub-menu"><ChevronRight /></Button>
                      )}
                      <Button type="button" variant="ghost" size="icon" onClick={() => remove(it.id)} aria-label="Hapus item"><Trash2 /></Button>
                    </div>
                  </div>
                )}
              />
            )}
          </CardContent>
        </Card>
      ) : (
        <Card><EmptyState title="Belum ada menu" description="Buat menu baru di panel kiri." /></Card>
      )}
    </div>
  );
}
