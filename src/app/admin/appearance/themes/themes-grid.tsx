"use client";
import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Check, Eye, Trash2, Upload, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { activateThemeAction, deleteThemeAction, uploadThemeAction } from "@/modules/appearance/actions";
import { adminUrl } from "@/lib/admin-path";

type T = { key: string; name: string; version: string; description: string | null; author: string | null; isSystem: boolean; baseTheme: string | null; color: string; layout: string; sidebar: string; serif: boolean };

function Thumb({ t }: { t: T }) {
  // Lightweight schematic preview of the theme's layout.
  const bar = <div className="h-1.5 rounded bg-current opacity-20" />;
  return (
    <div className="aspect-[16/10] overflow-hidden rounded-t-xl border-b bg-white p-3 text-slate-900" style={{ fontFamily: t.serif ? "Georgia, serif" : undefined }}>
      <div className="mb-2 flex items-center justify-between"><div className="h-2 w-12 rounded" style={{ background: t.color }} /><div className="flex gap-1">{[1, 2, 3].map((i) => <div key={i} className="h-1.5 w-5 rounded bg-slate-300" />)}</div></div>
      <div className={`grid h-[78%] gap-2 ${t.sidebar !== "none" ? "grid-cols-[1fr_30%]" : ""}`}>
        <div className="space-y-2">
          {t.layout === "magazine" ? (
            <>
              <div className="h-14 rounded" style={{ background: `${t.color}33` }} />
              <div className="grid grid-cols-3 gap-1.5">{[1, 2, 3].map((i) => <div key={i} className="h-8 rounded bg-slate-200" />)}</div>
            </>
          ) : t.layout === "grid" ? (
            <div className="grid grid-cols-2 gap-1.5">{[1, 2, 3, 4].map((i) => <div key={i} className="h-10 rounded bg-slate-200" />)}</div>
          ) : (
            [1, 2, 3].map((i) => <div key={i} className="space-y-1"><div className="h-2 w-3/4 rounded" style={{ background: t.color, opacity: 0.6 }} />{bar}{bar}</div>)
          )}
        </div>
        {t.sidebar !== "none" && <div className="space-y-1.5 rounded bg-slate-100 p-1.5">{bar}{bar}{bar}</div>}
      </div>
    </div>
  );
}

export function ThemesGrid({ themes, active }: { themes: T[]; active: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => { const r = await fn(); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); });

  return (
    <>
      <div className="mb-4 flex justify-end">
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) run(async () => uploadThemeAction(await f.text())); e.target.value = ""; }} />
        <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={pending}><Upload /> Unggah tema (theme.json)</Button>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {themes.map((t) => (
          <Card key={t.key} className={t.key === active ? "ring-2 ring-primary" : ""}>
            <Thumb t={t} />
            <div className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{t.name} <span className="text-xs font-normal text-muted-foreground">v{t.version}</span></p>
                  <p className="text-xs text-muted-foreground">oleh {t.author || "—"}{t.baseTheme ? ` · turunan ${t.baseTheme}` : ""}</p>
                </div>
                {t.key === active ? <Badge tone="green"><Check className="mr-1 size-3" />Aktif</Badge> : !t.isSystem && <Badge tone="violet">Unggahan</Badge>}
              </div>
              <p className="line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
              <div className="flex flex-wrap gap-2">
                {t.key !== active ? (
                  <>
                    <Button size="sm" disabled={pending} onClick={() => run(() => activateThemeAction(t.key))}>Aktifkan</Button>
                    <Button size="sm" variant="outline" asChild><a href={`/api/theme-preview?key=${t.key}`} target="_blank"><Eye /> Pratinjau</a></Button>
                    {!t.isSystem && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => confirm(`Hapus tema ${t.name}?`) && run(() => deleteThemeAction(t.key))}><Trash2 /></Button>}
                  </>
                ) : (
                  <Button size="sm" variant="outline" asChild><Link href={adminUrl("/admin/appearance/customize")}><SlidersHorizontal /> Kustomisasi</Link></Button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
      <details className="mt-8 rounded-xl border bg-background p-4 text-sm">
        <summary className="cursor-pointer font-medium">Format theme.json untuk unggahan</summary>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs">{`{
  "key": "ocean-blog",
  "name": "Ocean Blog",
  "version": "1.0.0",
  "author": "Nama Anda",
  "description": "Varian biru dari Aurora",
  "baseTheme": "default",          // default | magazine | minimal
  "defaults": {
    "primaryColor": "#0369a1",
    "homepageLayout": "grid",      // list | grid | magazine
    "sidebar": "right",            // right | left | none
    "headingFont": "serif",
    "customCss": ".theme-root h1 { letter-spacing: -0.03em }"
  }
}`}</pre>
        <p className="mt-2 text-muted-foreground">Tema unggahan bersifat deklaratif (tanpa kode yang dieksekusi) demi keamanan. Tema berbasis kode ditambahkan di <code>src/themes/</code> — lihat dokumentasi.</p>
      </details>
    </>
  );
}
