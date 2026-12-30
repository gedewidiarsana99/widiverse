"use client";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FeaturedImageBox } from "@/components/admin/editor-panels";
import { saveSettingsAction, sendTestEmailAction } from "@/modules/settings/actions";
import type { Settings, SettingsGroup } from "@/lib/settings-schema";

type FieldDef = { name: string; label: string; type?: "text" | "textarea" | "number" | "switch" | "select" | "password" | "image" | "code"; hint?: string; options?: [string, string][] };

const TIMEZONES = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Singapore", "UTC", "Europe/London", "America/New_York"];

export function SettingsTabs({ settings, pages, categories, canCode, canSeo }: { settings: Settings; pages: { id: string; title: string }[]; categories: { id: string; name: string }[]; canCode: boolean; canSeo: boolean }) {
  const groups: { key: SettingsGroup; label: string; fields: FieldDef[]; hidden?: boolean; note?: string }[] = [
    { key: "general", label: "Umum", fields: [
      { name: "siteName", label: "Nama website" }, { name: "tagline", label: "Deskripsi / tagline" }, { name: "siteUrl", label: "URL website", hint: "mis. https://contoh.com — dipakai untuk canonical, sitemap & RSS" },
      { name: "logoUrl", label: "Logo", type: "image", hint: "Dipakai di mode terang (dan di mode gelap kalau logo mode gelap kosong)" }, { name: "logoDarkUrl", label: "Logo mode gelap (opsional)", type: "image", hint: "Versi untuk latar gelap, mis. tulisan putih. Berganti otomatis saat pengunjung memakai mode gelap" }, { name: "faviconUrl", label: "Favicon", type: "image" },
      { name: "contactEmail", label: "Email kontak", hint: "Tampil sebagai tombol \"Kirim Email\" di halaman bertemplate Kontak. Link sosial media diambil dari tab Media Sosial" },
      { name: "timezone", label: "Zona waktu", type: "select", options: TIMEZONES.map((t) => [t, t]) },
      { name: "language", label: "Bahasa", type: "select", options: [["id", "Bahasa Indonesia"], ["en", "English"]] },
      { name: "dateFormat", label: "Format tanggal", type: "select", options: [["d MMMM yyyy", "19 Desember 2026"], ["dd/MM/yyyy", "19/12/2026"], ["MMMM d, yyyy", "Desember 19, 2026"], ["yyyy-MM-dd", "2026-12-19"]] },
    ] },
    { key: "reading", label: "Membaca", fields: [
      { name: "homepageDisplay", label: "Beranda menampilkan", type: "select", options: [["latest", "Artikel terbaru"], ["page", "Halaman statis"]] },
      { name: "homepagePageId", label: "Halaman statis beranda", type: "select", options: [["", "— pilih —"], ...pages.map((p) => [p.id, p.title] as [string, string])] },
      { name: "postsPerPage", label: "Artikel per halaman", type: "number" }, { name: "feedItems", label: "Item di RSS feed", type: "number" },
      { name: "discourageSearchEngines", label: "Minta mesin pencari tidak mengindeks situs ini", type: "switch" },
    ] },
    { key: "writing", label: "Menulis", fields: [
      { name: "defaultCategoryId", label: "Kategori default", type: "select", options: [["", "— tidak ada —"], ...categories.map((c) => [c.id, c.name] as [string, string])] },
      { name: "autosaveSeconds", label: "Interval autosave (detik)", type: "number" },
      { name: "permalinkStructure", label: "Struktur permalink", type: "select", options: [["plain", "/judul-artikel"], ["blog", "/blog/judul-artikel"], ["date", "/2026/12/judul-artikel"]], hint: "URL lama otomatis dialihkan ke struktur baru" },
    ] },
    { key: "comments", label: "Komentar", fields: [
      { name: "enabled", label: "Aktifkan komentar", type: "switch" }, { name: "requireApproval", label: "Komentar harus disetujui sebelum tampil", type: "switch" },
      { name: "requireNameEmail", label: "Wajib isi nama & email", type: "switch" }, { name: "nested", label: "Balasan bertingkat", type: "switch" },
      { name: "closeAfterDays", label: "Tutup komentar setelah (hari, 0 = tidak pernah)", type: "number" },
      { name: "blocklist", label: "Daftar blokir (satu kata/IP/email per baris → spam)", type: "textarea" },
      { name: "notifyAuthor", label: "Email penulis artikel saat ada komentar baru", type: "switch", hint: "Butuh pengaturan Email (SMTP). Komentar spam tidak dikirim" },
      { name: "notifyEmail", label: "Kirim juga notifikasi ke email ini", hint: "Opsional, mis. email moderator" },
    ] },
    { key: "antispam", label: "Anti-spam", note: "Berlaku untuk komentar dan form kontak. Honeypot, batas kiriman per IP, dan daftar blokir (tab Komentar) selalu aktif.", fields: [
      { name: "minSeconds", label: "Waktu isi minimal (detik)", type: "number", hint: "Kiriman yang lebih cepat dari ini dianggap robot dan masuk spam. 0 = mati" },
      { name: "maxLinks", label: "Maksimal link per kiriman", type: "number", hint: "Lebih dari ini → spam. Komentar dengan link selalu menunggu moderasi" },
      { name: "blockDuplicates", label: "Tolak teks yang sama dari email/IP yang sama dalam 24 jam", type: "switch" },
      { name: "autoApproveKnown", label: "Setujui otomatis komentator yang komentarnya pernah disetujui", type: "switch", hint: "Hanya untuk komentar tanpa link, dicocokkan lewat email" },
      { name: "turnstileSiteKey", label: "Cloudflare Turnstile: Site key", hint: "Gratis di dash.cloudflare.com → Turnstile → Add widget (masukkan domain situs). Kosongkan untuk mematikan" },
      { name: "turnstileSecretKey", label: "Cloudflare Turnstile: Secret key", type: "password", hint: "Biarkan untuk mempertahankan kunci tersimpan" },
      { name: "turnstileComments", label: "Pakai Turnstile di form komentar", type: "switch" },
      { name: "turnstileContact", label: "Pakai Turnstile di form kontak", type: "switch" },
    ] },
    { key: "contact", label: "Form Kontak", note: "Form tampil di halaman bertemplate Kontak (Halaman → edit → Template: Kontak). Pesan masuk ke menu Pesan.", fields: [
      { name: "enabled", label: "Tampilkan form kontak", type: "switch" },
      { name: "notifyEmail", label: "Kirim pesan baru ke email", hint: "Kosong = memakai Email kontak di tab Umum. Butuh pengaturan Email (SMTP)" },
      { name: "heading", label: "Judul form" },
      { name: "intro", label: "Teks pengantar", type: "textarea" },
      { name: "askSubject", label: "Tampilkan kolom Subjek", type: "switch" },
      { name: "successMessage", label: "Pesan setelah terkirim" },
    ] },
    { key: "smtp", label: "Email (SMTP)", note: "Dipakai untuk email reset kata sandi dan notifikasi komentar. Kata sandi disimpan di database; batasi akses database Anda. Bisa juga diisi lewat variabel lingkungan SMTP_URL.", fields: [
      { name: "host", label: "Host" }, { name: "port", label: "Port", type: "number" }, { name: "secure", label: "SSL/TLS", type: "switch" },
      { name: "user", label: "Username" }, { name: "password", label: "Kata sandi", type: "password", hint: "Biarkan untuk mempertahankan kata sandi tersimpan" },
      { name: "fromEmail", label: "Email pengirim" }, { name: "fromName", label: "Nama pengirim" },
    ] },
    { key: "social", label: "Media Sosial", fields: ["facebook", "twitter", "instagram", "youtube", "linkedin", "github"].map((n) => ({ name: n, label: n[0].toUpperCase() + n.slice(1), hint: "URL profil lengkap" })) },
    { key: "analytics", label: "Analitik", fields: [
      { name: "googleAnalyticsId", label: "Google Analytics 4 (Measurement ID)", hint: "G-XXXXXXX" }, { name: "googleTagManagerId", label: "Google Tag Manager", hint: "GTM-XXXXXX" },
      { name: "googleSiteVerification", label: "Verifikasi Google Search Console", hint: "Isi content dari meta google-site-verification" }, { name: "bingSiteVerification", label: "Verifikasi Bing Webmaster" },
      { name: "ahrefsSiteVerification", label: "Verifikasi Ahrefs (Webmaster Tools)", hint: "Di Ahrefs pilih metode “HTML tag”, lalu tempel kodenya (atau seluruh tag <meta>)" },
    ] },
    { key: "ads", label: "Iklan", note: "Google AdSense. Iklan hanya tampil di artikel, halaman, dan daftar artikel. Tidak pernah tampil di hasil pencarian, halaman 404, pratinjau, atau admin, sesuai kebijakan program AdSense. Jangan klik iklan sendiri, dan pastikan situs punya halaman Kebijakan Privasi.", fields: [
      { name: "enabled", label: "Aktifkan iklan", type: "switch" },
      { name: "publisherId", label: "ID penayang (Publisher ID)", hint: "ca-pub-XXXXXXXXXXXXXXXX dari AdSense → Akun → Informasi akun. Juga dipakai untuk /ads.txt" },
      { name: "autoAds", label: "Iklan otomatis (Auto ads)", type: "switch", hint: "Google memilih posisi sendiri. Atur jenis & kepadatannya di dasbor AdSense → Iklan" },
      { name: "slotBeforeContent", label: "Unit iklan: sebelum isi artikel", hint: "Angka data-ad-slot dari unit iklan Display responsif. Kosongkan untuk mematikan posisi ini" },
      { name: "slotInArticle", label: "Unit iklan: di dalam artikel", hint: "Unit iklan In-article (fluid)" },
      { name: "slotAfterContent", label: "Unit iklan: setelah isi artikel", hint: "Unit Display responsif" },
      { name: "slotListing", label: "Unit iklan: daftar artikel", hint: "Di bawah daftar artikel beranda, kategori, tag, arsip, penulis (bukan pencarian)" },
      { name: "slotSidebar", label: "Unit iklan: sidebar", hint: "Sidebar tidak lagi menempel (sticky) saat ada iklan, karena iklan dalam kotak mengambang dilarang" },
      { name: "inArticleEvery", label: "Iklan dalam artikel setiap … paragraf", type: "number", hint: "Disarankan 4 atau lebih agar konten tetap lebih banyak daripada iklan" },
      { name: "inArticleMax", label: "Maksimal iklan di dalam satu artikel", type: "number", hint: "0–5. Tidak pernah ditaruh tepat di akhir artikel" },
      { name: "minWords", label: "Minimal kata agar iklan dalam artikel muncul", type: "number", hint: "Artikel pendek tidak diberi iklan di tengah" },
      { name: "label", label: "Label di atas iklan", type: "select", options: [["Iklan", "Iklan"], ["Tautan Bersponsor", "Tautan Bersponsor"], ["Advertisement", "Advertisement"], ["Sponsored Links", "Sponsored Links"], ["none", "Tanpa label"]], hint: "AdSense hanya mengizinkan label “Iklan/Advertisements” atau “Tautan Bersponsor/Sponsored Links”" },
      { name: "showOnPages", label: "Tampilkan juga di halaman statis", type: "switch", hint: "Matikan untuk halaman seperti Kontak/Tentang. Per halaman bisa dimatikan lewat panel SEO" },
      { name: "hideForLoggedIn", label: "Sembunyikan iklan untuk pengguna yang login", type: "switch", hint: "Mencegah klik tidak sengaja pada iklan sendiri (klik tidak valid)" },
      { name: "nonPersonalized", label: "Hanya iklan non-personalisasi", type: "switch", hint: "Untuk pengunjung EEA/Inggris/Swiss tetap aktifkan pesan persetujuan (CMP) di AdSense → Privasi & pesan" },
      { name: "testMode", label: "Mode uji (data-adtest)", type: "switch", hint: "Untuk uji coba. Matikan setelah situs disetujui" },
      { name: "adsTxtExtra", label: "Baris tambahan ads.txt", type: "code", hint: "Opsional, untuk jaringan iklan lain. Baris Google dibuat otomatis" },
    ] },
    { key: "seo", label: "SEO", hidden: !canSeo, fields: [
      { name: "titleTemplate", label: "Template judul", hint: "%s = judul halaman, {site} = nama website" }, { name: "defaultMetaDescription", label: "Meta description default", type: "textarea" },
      { name: "defaultOgImage", label: "Gambar Open Graph default", type: "image" }, { name: "twitterHandle", label: "Akun X/Twitter", hint: "@akun" },
      { name: "robotsExtra", label: "Aturan tambahan robots.txt", type: "code" }, { name: "autoInternalLinks", label: "Internal linking otomatis", type: "switch", hint: "Menautkan penyebutan judul artikel lain/tag secara otomatis" },
    ] },
    { key: "code", label: "Kode Kustom", hidden: !canCode, note: "HTML/JavaScript ini disisipkan ke semua halaman publik. Hanya administrator.", fields: [
      { name: "head", label: "Kode di <head>", type: "code" }, { name: "bodyEnd", label: "Kode sebelum </body>", type: "code" },
    ] },
  ];
  return (
    <Tabs defaultValue="general">
      <TabsList>{groups.filter((g) => !g.hidden).map((g) => <TabsTrigger key={g.key} value={g.key}>{g.label}</TabsTrigger>)}</TabsList>
      {groups.filter((g) => !g.hidden).map((g) => (
        <TabsContent key={g.key} value={g.key}>
          <GroupForm group={g.key} fields={g.fields} initial={settings[g.key] as Record<string, unknown>} note={g.note} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

function GroupForm({ group, fields, initial, note }: { group: SettingsGroup; fields: FieldDef[]; initial: Record<string, unknown>; note?: string }) {
  const [pending, start] = useTransition();
  const form = useForm<Record<string, unknown>>({ defaultValues: initial });
  const submit = form.handleSubmit((values) =>
    start(async () => {
      const v = { ...values };
      for (const f of fields) if (f.type === "number") v[f.name] = Number(v[f.name]);
      const r = await saveSettingsAction(group, v);
      if (r.ok) { toast.success(r.message); form.reset(values); }
      else { toast.error(r.error); for (const [k, m] of Object.entries(r.fieldErrors ?? {})) form.setError(k, { message: m[0] }); }
    }),
  );
  return (
    <Card className="max-w-3xl">
      <CardContent>
        <form onSubmit={submit} className="space-y-5">
          {note && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{note}</p>}
          {fields.map((f) => {
            const error = form.formState.errors[f.name]?.message as string | undefined;
            if (f.type === "switch") return <label key={f.name} className="flex items-center justify-between gap-4 text-sm"><span>{f.label}{f.hint && <span className="block text-xs text-muted-foreground">{f.hint}</span>}</span><Switch {...form.register(f.name)} /></label>;
            if (f.type === "image") {
              const val = form.watch(f.name) as string;
              return (
                <Field key={f.name} label={f.label}>
                  <div className="grid gap-2 sm:grid-cols-[180px_1fr] sm:items-start">
                    <FeaturedImageBox value={val ? { id: "x", url: val, alt: null } : null} onChange={(m) => form.setValue(f.name, m?.url ?? "", { shouldDirty: true })} label={f.label} />
                    <Input {...form.register(f.name)} placeholder="atau tempel URL" />
                  </div>
                </Field>
              );
            }
            return (
              <Field key={f.name} label={f.label} hint={f.hint} error={error}>
                {f.type === "textarea" || f.type === "code" ? <Textarea rows={f.type === "code" ? 6 : 3} className={f.type === "code" ? "font-mono text-xs" : ""} {...form.register(f.name)} />
                  : f.type === "select" ? <Select {...form.register(f.name)}>{f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
                  : <Input type={f.type === "number" ? "number" : f.type === "password" ? "password" : "text"} autoComplete={f.type === "password" ? "new-password" : undefined} {...form.register(f.name)} />}
              </Field>
            );
          })}
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan perubahan</Button>
            {group === "smtp" && <TestEmailButton dirty={form.formState.isDirty} />}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function TestEmailButton({ dirty }: { dirty: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() => {
        if (dirty) { toast.error("Simpan perubahan dulu, lalu kirim email uji."); return; }
        start(async () => {
          const r = await sendTestEmailAction();
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : <Mail />} Kirim email uji
    </Button>
  );
}
