"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowLeft, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/admin/page-header";
import { adminUrl } from "@/lib/admin-path";
import { slugify } from "@/lib/utils";
import { deleteContentTypeAction, saveContentTypeAction } from "@/modules/entries/actions";
import { FIELD_TYPES } from "@/modules/entries/fields";
import type { ContentFieldDef } from "@/db/schema";

type FieldRow = Required<Omit<ContentFieldDef, "options" | "help">> & { options: string[]; help: string };
type TypeValue = { id?: string; key: string; name: string; singular: string; description: string; hasArchive: boolean; fields: FieldRow[] };

const fieldKey = (label: string) => slugify(label).replace(/-/g, "_").replace(/^[^a-z]+/, "").slice(0, 40) || "field";

export function TypeForm({ initial, siteUrl }: { initial: TypeValue | null; siteUrl: string }) {
  const router = useRouter();
  const [v, setV] = useState<TypeValue>(initial ?? { key: "", name: "", singular: "", description: "", hasArchive: true, fields: [] });
  const [keyTouched, setKeyTouched] = useState(!!initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();

  const setField = (i: number, patch: Partial<FieldRow>) => setV((x) => ({ ...x, fields: x.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) }));
  const move = (i: number, d: -1 | 1) => setV((x) => {
    const f = [...x.fields];
    [f[i], f[i + d]] = [f[i + d], f[i]];
    return { ...x, fields: f };
  });

  const save = () => start(async () => {
    const r = await saveContentTypeAction(v);
    if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast.error(r.error); return; }
    setErrors({});
    toast.success(r.message);
    if (!v.id) router.replace(adminUrl(`/admin/content-types/${r.data!.id}`));
    router.refresh();
  });
  const remove = () => {
    if (!v.id || !confirm(`Hapus jenis konten “${v.name}”? Hanya bisa jika belum ada entrinya.`)) return;
    start(async () => {
      const r = await deleteContentTypeAction(v.id!);
      if (r.ok) { toast.success(r.message); router.push(adminUrl("/admin/content-types")); } else toast.error(r.error);
    });
  };
  const err = (k: string) => errors[k]?.[0];

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4">
      <PageHeader
        title={v.id ? `Jenis konten: ${initial?.name}` : "Jenis konten baru"}
        actions={<>
          <Button asChild variant="ghost" size="sm"><Link href={adminUrl("/admin/content-types")}><ArrowLeft /> Semua jenis</Link></Button>
          {v.id && <Button asChild variant="outline" size="sm"><Link href={adminUrl(`/admin/entries/${initial?.key}`)}>Kelola entri</Link></Button>}
          <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan</Button>
        </>}
      />
      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama (jamak)" hint="Contoh: Produk, Event, Portofolio" error={err("name")}>
            <Input value={v.name} onChange={(e) => { const name = e.target.value; setV((x) => ({ ...x, name, key: keyTouched ? x.key : slugify(name).slice(0, 40) })); }} required maxLength={60} />
          </Field>
          <Field label="Nama tunggal" hint="Dipakai di tombol dan pesan, misalnya “Produk”" error={err("singular")}>
            <Input value={v.singular} onChange={(e) => setV({ ...v, singular: e.target.value })} required maxLength={60} />
          </Field>
          <Field label="Alamat (key)" hint={`Halaman daftar: ${siteUrl}/${v.key || "…"} · entri: ${siteUrl}/${v.key || "…"}/nama-entri`} error={err("key")}>
            <Input value={v.key} onChange={(e) => { setKeyTouched(true); setV({ ...v, key: e.target.value.toLowerCase() }); }} required maxLength={40} className="font-mono" />
          </Field>
          <Field label="Deskripsi" hint="Tampil di bagian atas halaman daftar">
            <Textarea rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} maxLength={500} />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Checkbox checked={v.hasArchive} onChange={(e) => setV({ ...v, hasArchive: e.target.checked })} />
            Tampilkan halaman daftar di /{v.key || "…"}
          </label>
          {v.id && initial && v.key !== initial.key && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2 dark:bg-amber-950 dark:text-amber-200">Mengganti alamat mengubah URL semua entri. Tautan lama tidak otomatis dialihkan; tambahkan redirect di SEO &amp; Redirect bila perlu.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Field kustom</CardTitle>
          <Button type="button" size="sm" variant="outline" onClick={() => setV((x) => ({ ...x, fields: [...x.fields, { key: "", label: "", type: "text", required: false, options: [], help: "" }] }))}><Plus /> Tambah field</Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {v.fields.length === 0 && <p className="text-sm text-muted-foreground">Belum ada field. Judul, isi, ringkasan, dan gambar unggulan sudah tersedia otomatis.</p>}
          {v.fields.map((f, i) => (
            <div key={i} className="grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_1fr_10rem_auto]">
              <Field label="Label" error={err(`fields.${i}.label`)}>
                <Input value={f.label} onChange={(e) => { const label = e.target.value; setField(i, { label, ...(f.key && f.key !== fieldKey(f.label) ? {} : { key: fieldKey(label) }) }); }} placeholder="Harga" />
              </Field>
              <Field label="Kunci" hint="Untuk API" error={err(`fields.${i}.key`)}>
                <Input value={f.key} onChange={(e) => setField(i, { key: e.target.value })} className="font-mono" placeholder="harga" />
              </Field>
              <Field label="Jenis">
                <Select value={f.type} onChange={(e) => setField(i, { type: e.target.value as FieldRow["type"] })}>
                  {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </Select>
              </Field>
              <div className="flex items-end gap-1">
                <Button type="button" size="icon" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Naikkan"><ArrowUp /></Button>
                <Button type="button" size="icon" variant="ghost" disabled={i === v.fields.length - 1} onClick={() => move(i, 1)} aria-label="Turunkan"><ArrowDown /></Button>
                <Button type="button" size="icon" variant="ghost" className="text-destructive" onClick={() => setV((x) => ({ ...x, fields: x.fields.filter((_, j) => j !== i) }))} aria-label="Hapus field"><Trash2 /></Button>
              </div>
              {f.type === "select" && (
                <Field label="Pilihan (satu per baris)" error={err(`fields.${i}.options`)}>
                  <Textarea rows={3} value={f.options.join("\n")} onChange={(e) => setField(i, { options: e.target.value.split("\n").map((o) => o.trim()).filter(Boolean) })} />
                </Field>
              )}
              <Field label="Petunjuk" hint="Opsional, tampil di bawah field saat mengisi">
                <Input value={f.help} onChange={(e) => setField(i, { help: e.target.value })} maxLength={200} />
              </Field>
              {f.type !== "boolean" && (
                <label className="flex items-center gap-2 self-end pb-2 text-sm"><Checkbox checked={f.required} onChange={(e) => setField(i, { required: e.target.checked })} /> Wajib diisi</label>
              )}
            </div>
          ))}
          {v.id && <p className="text-xs text-muted-foreground">Kalau field dihapus atau kuncinya diganti, isinya tidak lagi ditampilkan dan akan hilang dari entri saat entri itu disimpan lagi.</p>}
        </CardContent>
      </Card>
      {v.id && <Button type="button" variant="ghost" className="text-destructive" onClick={remove} disabled={pending}><Trash2 /> Hapus jenis konten</Button>}
    </form>
  );
}
