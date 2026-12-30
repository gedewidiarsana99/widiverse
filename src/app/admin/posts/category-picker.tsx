"use client";
/** Category checkboxes of the post editor, with a small form to add a category without leaving the article. */
import { useState, useTransition } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { saveCategoryAction } from "@/modules/taxonomy/actions";

type Category = { id: string; name: string; depth: number };

export function CategoryPicker({ categories, value, onChange, canCreate }: { categories: Category[]; value: string[]; onChange: (ids: string[]) => void; canCreate: boolean }) {
  const [added, setAdded] = useState<(Category & { parentId: string })[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const [pending, start] = useTransition();

  // New ones are shown under their parent until the page data itself contains them.
  const list = [...categories];
  for (const c of added) {
    if (list.some((x) => x.id === c.id)) continue;
    const parent = list.findIndex((x) => x.id === c.parentId);
    list.splice(parent < 0 ? list.length : parent + 1, 0, c);
  }

  const add = () => {
    const wanted = name.trim();
    if (!wanted || pending) return;
    const same = list.find((c) => c.name.toLowerCase() === wanted.toLowerCase());
    const done = (id: string) => {
      if (!value.includes(id)) onChange([...value, id]);
      setName(""); setParentId(""); setOpen(false);
    };
    if (same) { done(same.id); toast.info(`Kategori “${same.name}” sudah ada, jadi langsung dipilih.`); return; }
    start(async () => {
      const r = await saveCategoryAction({ name: wanted, parentId });
      if (!r.ok) return void toast.error(r.error);
      const depth = (list.find((c) => c.id === parentId)?.depth ?? -1) + 1;
      setAdded((a) => [...a, { id: r.data!.id, name: wanted, depth, parentId }]);
      done(r.data!.id);
      toast.success(`Kategori “${wanted}” dibuat dan dipilih`);
    });
  };

  return (
    <div className="space-y-3">
      <div className="max-h-56 space-y-1.5 overflow-y-auto">
        {list.length === 0 && <p className="text-sm text-muted-foreground">Belum ada kategori.</p>}
        {list.map((c) => (
          <label key={c.id} className="flex items-center gap-2 text-sm" style={{ paddingLeft: c.depth * 16 }}>
            <Checkbox checked={value.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((x) => x !== c.id))} />
            {c.name}
          </label>
        ))}
      </div>
      {canCreate && (open ? (
        <div className="space-y-2 rounded-lg border p-3">
          <Input autoFocus value={name} maxLength={100} aria-label="Nama kategori baru" placeholder="Nama kategori baru" onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } else if (e.key === "Escape") setOpen(false); }} />
          <Select value={parentId} onChange={(e) => setParentId(e.target.value)} aria-label="Kategori induk">
            <option value="">Tanpa induk</option>
            {list.map((c) => <option key={c.id} value={c.id}>{"— ".repeat(c.depth)}{c.name}</option>)}
          </Select>
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={add} disabled={pending || !name.trim()}>{pending && <Loader2 className="animate-spin" />} Tambah</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Batal</Button>
          </div>
        </div>
      ) : (
        <Button type="button" size="sm" variant="ghost" className="px-0 text-primary hover:bg-transparent hover:underline" onClick={() => setOpen(true)}><Plus /> Kategori baru</Button>
      ))}
    </div>
  );
}
