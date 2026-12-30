"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Copy, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { useSaveShortcut } from "@/components/admin/editor-shell";
import { RichTextEditor } from "@/components/editor/rich-text-editor";
import { adminUrl } from "@/lib/admin-path";
import { slugify } from "@/lib/utils";
import { deleteBlockAction, saveBlockAction } from "@/modules/blocks/actions";

type Value = { id?: string; name: string; key: string; content: string };

export function BlockEditor({ initial }: { initial: Value | null }) {
  const router = useRouter();
  const [v, setV] = useState<Value>(initial ?? { name: "", key: "", content: "" });
  const [keyTouched, setKeyTouched] = useState(!!initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const code = `[blok:${v.key || slugify(v.name) || "…"}]`;

  const save = () => start(async () => {
    const r = await saveBlockAction(v);
    if (!r.ok) { setErrors(r.fieldErrors ?? {}); toast.error(r.error); return; }
    setErrors({});
    toast.success(r.message);
    setV((x) => ({ ...x, id: r.data!.id, key: r.data!.key }));
    if (!v.id) router.replace(adminUrl(`/admin/blocks/${r.data!.id}`));
    router.refresh();
  });
  useSaveShortcut(() => { if (!pending) save(); });
  const remove = () => {
    if (!v.id || !confirm(`Hapus blok “${v.name}”? Tempat yang memakai ${code} akan kosong.`)) return;
    start(async () => {
      const r = await deleteBlockAction(v.id!);
      if (r.ok) { toast.success(r.message); router.push(adminUrl("/admin/blocks")); } else toast.error(r.error);
    });
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm"><Link href={adminUrl("/admin/blocks")}><ArrowLeft /> Semua blok</Link></Button>
        <div className="flex-1" />
        {v.id && <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={remove} disabled={pending}><Trash2 /> Hapus</Button>}
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan</Button>
      </div>
      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Nama blok" error={errors.name?.[0]}>
            <Input value={v.name} onChange={(e) => { const name = e.target.value; setV((x) => ({ ...x, name, key: keyTouched ? x.key : slugify(name).slice(0, 60) })); }} maxLength={80} required placeholder="Kotak promo" />
          </Field>
          <Field label="Kode" hint="Huruf kecil, angka, dan tanda hubung" error={errors.key?.[0]}>
            <Input value={v.key} onChange={(e) => { setKeyTouched(true); setV({ ...v, key: e.target.value.toLowerCase() }); }} maxLength={60} className="font-mono" />
          </Field>
          <div className="flex items-end">
            <Button type="button" variant="outline" onClick={() => navigator.clipboard.writeText(code).then(() => toast.success(`${code} disalin`))}><Copy /> Salin {code}</Button>
          </div>
          {v.id && initial && v.key !== initial.key && <p className="text-sm text-amber-700 sm:col-span-3 dark:text-amber-300">Mengganti kode membuat [blok:{initial.key}] yang sudah terpasang tidak tampil lagi.</p>}
        </CardContent>
      </Card>
      <RichTextEditor value={v.content} onChange={(content) => setV((x) => ({ ...x, content }))} placeholder="Isi blok…" />
    </form>
  );
}
