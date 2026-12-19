"use client";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/input";
import { themeConfigSchema, type ThemeConfig } from "@/themes/types";
import { saveThemeSettingsAction } from "@/modules/appearance/actions";
import { adminUrl } from "@/lib/admin-path";

export function CustomizeForm({ themeKey, initial, logoUrl }: { themeKey: string; initial: ThemeConfig; logoUrl: string }) {
  const [pending, start] = useTransition();
  const [frameKey, setFrameKey] = useState(0);
  const form = useForm<ThemeConfig>({ resolver: zodResolver(themeConfigSchema) as never, defaultValues: initial });
  const { register } = form;
  const v = useWatch({ control: form.control });

  const save = form.handleSubmit((values) =>
    start(async () => {
      const r = await saveThemeSettingsAction(themeKey, values);
      if (r.ok) { toast.success(r.message); setFrameKey((k) => k + 1); } else toast.error(r.error);
    }),
  );

  return (
    <form onSubmit={save} className="grid gap-6 xl:grid-cols-[380px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Warna</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <Field label="Warna utama"><div className="flex gap-2"><input type="color" {...register("primaryColor")} className="h-9 w-12 cursor-pointer rounded border" /><Input {...register("primaryColor")} /></div></Field>
            <Field label="Warna aksen"><div className="flex gap-2"><input type="color" {...register("accentColor")} className="h-9 w-12 cursor-pointer rounded border" /><Input {...register("accentColor")} /></div></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Tipografi</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <Field label="Font isi"><Select {...register("bodyFont")}><option value="inter">Inter</option><option value="system">System UI</option><option value="serif">Serif</option><option value="mono">Monospace</option></Select></Field>
            <Field label="Font judul"><Select {...register("headingFont")}><option value="inter">Inter</option><option value="system">System UI</option><option value="serif">Serif</option><option value="mono">Monospace</option></Select></Field>
            <Field label="Ukuran dasar (px)"><Input type="number" min={14} max={20} {...register("baseFontSize", { valueAsNumber: true })} /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Header & Layout</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Gaya header"><Select {...register("headerStyle")}><option value="simple">Sederhana (logo kiri)</option><option value="centered">Tengah (masthead)</option></Select></Field>
            <Field label="Palet warna" hint="Untuk tema yang mendukung (Tekno)"><Select {...register("palette")}><option value="grafit">Grafit & Teal</option><option value="nord">Nord</option><option value="mocha">Mocha (ungu lembut)</option><option value="navy">Navy (lama)</option></Select></Field>
            <Field label="Mode warna awal" hint="Untuk pengunjung baru; mereka tetap bisa mengganti"><Select {...register("colorMode")}><option value="system">Ikuti perangkat</option><option value="dark">Gelap</option><option value="light">Terang</option></Select></Field>
            <label className="flex items-center justify-between text-sm">Header lengket (sticky) <Switch {...register("stickyHeader")} /></label>
            <label className="flex items-center justify-between text-sm">Ikon pencarian di header <Switch {...register("showSearchInHeader")} /></label>
            <Field label="Layout beranda"><Select {...register("homepageLayout")}><option value="list">Daftar</option><option value="grid">Grid kartu</option><option value="magazine">Majalah</option></Select></Field>
            <Field label="Sidebar"><Select {...register("sidebar")}><option value="right">Kanan</option><option value="left">Kiri</option><option value="none">Tanpa sidebar</option></Select></Field>
            <p className="text-xs text-muted-foreground">Logo: {logoUrl ? "terpasang" : "belum"} — <Link href={adminUrl("/admin/settings")} className="text-primary hover:underline">ubah di Pengaturan</Link></p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Hero beranda</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">Dipakai tema yang punya hero (mis. Tekno). Kosongkan untuk memakai nama &amp; tagline situs.</p>
            <Field label="Label kecil"><Input placeholder="Blog Teknologi" {...register("heroBadge")} /></Field>
            <Field label="Judul" hint="Apit kata dengan *bintang* untuk mewarnainya"><Input placeholder="Tips & tutorial, dijelaskan dengan *mudah*." {...register("heroTitle")} /></Field>
            <Field label="Deskripsi"><Textarea rows={3} {...register("heroDescription")} /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Footer</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Teks footer" hint="Kosongkan untuk teks hak cipta otomatis"><Input {...register("footerText")} /></Field>
            <label className="flex items-center justify-between text-sm">Tampilkan “Dibuat dengan Modern CMS” <Switch {...register("showPoweredBy")} /></label>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>CSS Kustom</CardTitle></CardHeader>
          <CardContent><Textarea rows={8} className="font-mono text-xs" placeholder=".theme-root h1 { … }" {...register("customCss")} /></CardContent>
        </Card>
        <Button disabled={pending} className="w-full">{pending && <Loader2 className="animate-spin" />} Simpan & Terbitkan</Button>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Pratinjau langsung (diperbarui setelah disimpan)</span>
          <a href="/" target="_blank" className="flex items-center gap-1 text-primary hover:underline">Buka situs <ExternalLink className="size-3.5" /></a>
        </div>
        <div className="flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs">
          <span className="size-3 rounded-full" style={{ background: v.primaryColor }} /> {v.primaryColor} · {v.homepageLayout} · sidebar {v.sidebar} · {v.bodyFont}/{v.headingFont}
        </div>
        <iframe key={frameKey} src="/" title="Pratinjau situs" className="h-[78vh] w-full rounded-xl border bg-white" />
      </div>
    </form>
  );
}
