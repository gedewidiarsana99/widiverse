"use client";
/** Shared create/edit/delete UI for categories and tags. */
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Pencil, Trash2, Tags as TagsIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { FeaturedImageBox, type ImageRef } from "@/components/admin/editor-panels";
import type { ActionResult } from "@/lib/utils";
import type { TermInput } from "@/modules/taxonomy/actions";

export type Term = { id: string; name: string; slug: string; description: string | null; count: number; depth?: number; parentId?: string | null; imageId?: string | null; imageUrl?: string | null };

export function TermManager({ kind, terms, save, remove }: { kind: "category" | "tag"; terms: Term[]; save: (v: TermInput) => Promise<ActionResult<unknown>>; remove: (id: string) => Promise<ActionResult> }) {
  const [editing, setEditing] = useState<Term | null>(null);
  const [image, setImage] = useState<ImageRef>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const form = useForm<TermInput>({ defaultValues: { name: "", slug: "", description: "", parentId: "" } });
  const label = kind === "category" ? "Kategori" : "Tag";

  const edit = (t: Term | null) => {
    setEditing(t);
    form.reset({ id: t?.id, name: t?.name ?? "", slug: t?.slug ?? "", description: t?.description ?? "", parentId: t?.parentId ?? "" });
    setImage(t?.imageId && t.imageUrl ? { id: t.imageId, url: t.imageUrl, alt: null } : null);
  };

  const onSubmit = form.handleSubmit((v) =>
    start(async () => {
      const r = await save({ ...v, imageId: image?.id ?? "" });
      if (r.ok) { toast.success(r.message); edit(null); router.refresh(); } else toast.error(r.error);
    }),
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr] xl:grid-cols-[340px_1fr]">
      <Card className="h-fit">
        <CardHeader><CardTitle>{editing ? `Edit ${label}` : `Tambah ${label}`}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Nama"><Input {...form.register("name", { required: true })} /></Field>
            <Field label="Slug" hint="Kosongkan untuk dibuat otomatis"><Input {...form.register("slug")} /></Field>
            {kind === "category" && (
              <Field label="Induk">
                <Select {...form.register("parentId")}>
                  <option value="">(tidak ada)</option>
                  {terms.filter((t) => t.id !== editing?.id).map((t) => <option key={t.id} value={t.id}>{"— ".repeat(t.depth ?? 0)}{t.name}</option>)}
                </Select>
              </Field>
            )}
            <Field label="Deskripsi"><Textarea rows={3} {...form.register("description")} /></Field>
            {kind === "category" && <Field label="Gambar kategori"><FeaturedImageBox value={image} onChange={setImage} label="Gambar" /></Field>}
            <div className="flex gap-2">
              <Button disabled={pending}>{pending && <Loader2 className="animate-spin" />}{editing ? "Perbarui" : `Tambah ${label}`}</Button>
              {editing && <Button type="button" variant="outline" onClick={() => edit(null)}>Batal</Button>}
            </div>
          </form>
        </CardContent>
      </Card>
      <Card>
        {terms.length === 0 ? (
          <EmptyState icon={<TagsIcon />} title={`Belum ada ${label.toLowerCase()}`} />
        ) : (
          <Table>
            <THead><tr><TH>Nama</TH><TH className="hidden sm:table-cell">Slug</TH><TH className="hidden md:table-cell lg:hidden xl:table-cell">Deskripsi</TH><TH>Artikel</TH><TH /></tr></THead>
            <TBody>
              {terms.map((t) => (
                <TR key={t.id}>
                  <TD className="font-medium" style={{ paddingLeft: 16 + (t.depth ?? 0) * 18 }}>{(t.depth ?? 0) > 0 && <span className="text-muted-foreground">└ </span>}{t.name}</TD>
                  <TD className="hidden font-mono text-xs text-muted-foreground sm:table-cell">{t.slug}</TD>
                  <TD className="hidden max-w-xs truncate text-muted-foreground md:table-cell lg:hidden xl:table-cell">{t.description || "—"}</TD>
                  <TD>{t.count}</TD>
                  <TD className="whitespace-nowrap text-right">
                    <Button variant="ghost" size="icon" onClick={() => edit(t)} aria-label="Edit"><Pencil /></Button>
                    <Button variant="ghost" size="icon" aria-label="Hapus" onClick={() => confirm(`Hapus ${label.toLowerCase()} “${t.name}”? Artikel tidak ikut terhapus.`) && start(async () => { const r = await remove(t.id); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); })}><Trash2 /></Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
