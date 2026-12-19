"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Globe, Loader2, Plus, Pencil, Trash2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { deleteSiteAction, saveSiteAction } from "@/modules/sites/actions";
import { switchSiteAction } from "@/app/admin/actions";
import { adminUrl } from "@/lib/admin-path";

type S = { id: string; name: string; description: string | null; themeKey: string; isDefault: boolean; posts: number; domains: string[] };

export function SitesManager({ sites, themes, currentSiteId }: { sites: S[]; themes: { key: string; name: string }[]; currentSiteId: string }) {
  const [editing, setEditing] = useState<{ id?: string; name: string; description: string; domains: string; themeKey: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <div className="mb-4 flex justify-end"><Button onClick={() => setEditing({ name: "", description: "", domains: "", themeKey: "default" })}><Plus /> Tambah Website</Button></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sites.map((s) => (
          <Card key={s.id} className={s.id === currentSiteId ? "ring-2 ring-primary" : ""}>
            <CardContent className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div><p className="font-semibold">{s.name}</p><p className="text-xs text-muted-foreground">{s.posts} artikel · tema {s.themeKey}</p></div>
                <div className="flex gap-1">{s.isDefault && <Badge tone="blue">Default</Badge>}{s.id === currentSiteId && <Badge tone="green">Sedang dikelola</Badge>}</div>
              </div>
              <ul className="space-y-1 text-sm">{s.domains.map((d, i) => <li key={d} className="flex items-center gap-1.5 text-muted-foreground"><Globe className="size-3.5" />{d}{i === 0 && <span className="text-[10px] uppercase">utama</span>}</li>)}</ul>
              <div className="flex flex-wrap gap-2">
                {s.id !== currentSiteId && <Button size="sm" variant="outline" onClick={() => switchSiteAction(s.id).then((ok) => ok && window.location.assign(adminUrl("/admin")))}><LogIn /> Kelola</Button>}
                <Button size="sm" variant="ghost" onClick={() => setEditing({ id: s.id, name: s.name, description: s.description ?? "", domains: s.domains.join("\n"), themeKey: s.themeKey })}><Pencil /> Edit</Button>
                {!s.isDefault && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => confirm(`Nonaktifkan website ${s.name}? Domainnya akan dilepas.`) && start(async () => { const r = await deleteSiteAction(s.id); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); })}><Trash2 /></Button>}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent title={editing.id ? "Edit website" : "Website baru"} description="Arahkan DNS domain ke server ini; CMS memilih website berdasarkan header Host.">
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveSiteAction({ ...editing, domains: editing.domains.split(/[\s,]+/).filter(Boolean) }); if (r.ok) { toast.success(r.message); setEditing(null); router.refresh(); } else toast.error(r.error); }); }}>
              <Field label="Nama website"><Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required /></Field>
              <Field label="Deskripsi"><Textarea rows={2} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Field>
              <Field label="Domain (satu per baris, pertama = utama)" hint="mis. blog.contoh.com"><Textarea rows={3} className="font-mono text-xs" value={editing.domains} onChange={(e) => setEditing({ ...editing, domains: e.target.value })} required /></Field>
              {!editing.id && <Field label="Tema awal"><Select value={editing.themeKey} onChange={(e) => setEditing({ ...editing, themeKey: e.target.value })}>{themes.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</Select></Field>}
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditing(null)}>Batal</Button><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan</Button></div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
