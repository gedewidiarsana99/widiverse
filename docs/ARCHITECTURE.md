# Arsitektur Modern CMS

## 1. Gambaran umum

```
Browser ──► proxy/Next.js App Router
             ├─ (site)/*        render publik, tema dipilih per situs
             ├─ admin/*         Server Components + Server Actions
             └─ api/*           upload media, tracking, auth, preview tema
                     │
             src/modules/*      logika domain (validasi Zod, RBAC, query Drizzle)
                     │
             src/db (Drizzle) ──► PostgreSQL  (atau PGlite saat dev)
             src/lib/storage  ──► disk lokal  (atau S3-compatible)
```

- **Server Actions** dipakai untuk semua mutasi admin. Tiap action memanggil `assertPermission()` lebih dulu, lalu memvalidasi input dengan Zod, menulis ke DB, mencatat `activity_logs`, dan memanggil `revalidatePath`.
- **Halaman admin** memakai `requireAdmin(permission)`. Jika belum login, pengguna diarahkan ke `/login`. Jika izinnya kurang, halaman memanggil `forbidden()` (butuh `experimental.authInterrupts`).
- Semua route bersifat dinamis karena tenant ditentukan dari header `Host`.

### Kenapa Drizzle, bukan Prisma
Tag `latest` Prisma saat proyek dibuat adalah 8.0 RC. Drizzle stabil, tanpa engine biner, dan bisa memakai driver `pg` maupun PGlite dengan schema yang sama.

## 2. Database

Schema ada di `src/db/schema.ts` dan migrasinya di `drizzle/`. Tabel utamanya:

| Kelompok | Tabel |
| --- | --- |
| Tenant | `sites`, `site_domains`, `site_members` |
| Auth/RBAC | `users`, `roles`, `permissions`, `role_permissions` |
| Konten | `posts`, `pages`, `post_revisions`, `categories`, `tags`, `post_categories`, `post_tags`, `series`, `comments` |
| Media | `media` (kolom `variants` JSON berisi ukuran responsif) |
| Tampilan | `themes`, `theme_settings`, `menus`, `menu_items`, `widgets` |
| Sistem | `site_settings` (JSON per grup), `redirects`, `broken_links`, `link_scans`, `site_stats_daily`, `activity_logs` |

Driver DB dipilih dari `DATABASE_URL`: `postgres://…` memakai node-postgres (pool), sedangkan `pglite:./path` memakai PGlite embedded. PGlite hanya mendukung satu proses.

## 3. Multi-website (tenant)

- Setiap tabel konten memiliki kolom `site_id`, dan setiap query modul selalu memfilter dengan `site_id`.
- **Publik:** `getPublicSite()` (`src/lib/tenant.ts`) mencocokkan `Host` dengan `site_domains`. Jika tidak cocok, situs default yang dipakai.
- **Admin:** situs aktif disimpan di cookie `cms_admin_site` dan bisa diganti lewat pemilih situs di topbar. Pengguna hanya bisa memilih situs yang ia ikuti sebagai anggota (`site_members`). `super_admin` bisa memilih semua situs.
- Situs baru (Admin → Situs) otomatis mendapat pengaturan default, keanggotaan pembuatnya, menu, dan widget.

## 4. RBAC

Katalog izin dan peran ada di `src/lib/permissions.ts`. Seed menyalinnya ke DB, dan pengecekan runtime membaca dari DB (`src/lib/rbac.ts`), jadi matriksnya bisa diubah tanpa deploy ulang.

| Peran | Level | Ringkasan |
| --- | --- | --- |
| super_admin | 100 | Semua situs, kelola situs |
| administrator | 80 | Penuh pada satu situs (pengguna, tema, pengaturan, SEO) |
| editor | 60 | Semua konten, kategori, komentar, media |
| author | 40 | Menerbitkan artikel sendiri |
| contributor | 20 | Menulis artikel; tombol utama menjadi "Kirim untuk Review" (status `pending`) |
| subscriber | 10 | Profil sendiri |

Aturan tambahannya:
- Pengguna tidak bisa membuat atau mengubah akun dengan level yang sama atau lebih tinggi dari levelnya sendiri.
- Izin `*.own` membatasi pengguna ke konten miliknya sendiri.
- Custom HTML/JS (code injection, widget HTML) hanya bisa diubah oleh pemegang izin `code.inject`, yang dimiliki administrator ke atas.

## 5. Konten

- **Artikel:** statusnya `draft`, `pending`, `scheduled`, `published`, atau `trash`.
  - Artikel terjadwal tampil otomatis tanpa cron, karena filter `isLive()` memeriksa `published_at <= now()`.
  - Revisi disimpan pada setiap save (maksimal 30 per artikel) dan bisa dipulihkan.
  - Autosave menyimpan satu revisi khusus sehingga artikel yang sudah terbit tidak ikut berubah.
  - Editor (`src/components/admin/use-unsaved.tsx`) membandingkan semua isian dengan yang ada di server, bukan hanya judul dan isi. Selama berbeda, tandanya "Perubahan belum disimpan" dan ada peringatan saat keluar lewat tautan admin, muat ulang, atau tutup tab. Tombol Kembali browser belum dijaga.
  - Enter di isian mana pun tidak menerbitkan; dari judul, Enter memindahkan kursor ke isi. Konten yang tampil punya tombol "Jadikan Draf" dengan konfirmasi, menggantikan "Simpan Draf".
  - Bingkai editor (`src/components/admin/editor-shell.tsx`): baris tombol menempel di atas, dan di bawah lebar `xl` panel samping menjadi laci yang dibuka lewat tombol Pengaturan. Ctrl+S menyimpan draf sebagai draf dan memperbarui konten yang sudah tampil; tidak pernah menerbitkan draf.
  - Pemeriksaan sebelum terbit (`src/app/admin/posts/publish-check.tsx`): isi, kategori, gambar unggulan, teks alt, dan deskripsi. Muncul sebagai dialog saat pertama kali diterbitkan, dan tidak pernah memblokir.
  - Duplikat (`duplicatePostAction`) menyalin isi, gambar unggulan, kategori, tag, dan bahasa ke draf baru. Tanggal, teks SEO, ringkasan, seri, dan terjemahan tidak ikut.
  - Setelah autosave membuat draf dari `/posts/new`, alamat browser diganti tanpa memberi tahu router Next.js. Jika router tahu, server action berikutnya memuat halaman edit dan isian yang belum disimpan hilang.
  - Menu samping (`nav-config.ts`): halaman yang jarang dipakai ada di grup `folded` "Lanjutan", yang terbuka sendiri saat salah satu halamannya dibuka.
  - Sebelum media dihapus, `src/modules/media/usage.ts` mencari pemakaiannya di artikel, halaman, konten kustom, kategori, blok, widget, tema, pengaturan, newsletter, dan foto profil.
- **Slug** dibuat otomatis dari judul atau diisi manual, dan dijaga unik di seluruh artikel dan halaman. Slug yang dipakai sistem (`admin`, `category`, dll.) ditolak.
- **Permalink:** strukturnya `plain` (`/slug`), `blog` (`/blog/slug`), atau `date` (`/2026/12/slug`), diatur di Pengaturan → Menulis. URL dengan format yang salah dialihkan ke URL kanonis.
- **Preview:** `/preview/post/[id]` dan `/preview/page/[id]` hanya bisa dibuka oleh pengguna yang boleh mengedit konten tersebut.
- **Sanitasi:** HTML dari editor dibersihkan dengan `sanitize-html` (`src/lib/sanitize.ts`). Satu-satunya iframe yang diizinkan adalah YouTube (nocookie).

### Alur kerja redaksi
- Artikel punya **reviewer** (`posts.assignee_id`, dipilih dari anggota situs yang punya `posts.edit_any`) dan **penulis pendamping** (`post_authors`).
  - Penulis pendamping boleh mengedit tetapi tidak boleh menghapus.
  - Semua penulis tampil di byline dan JSON-LD.
- **Catatan redaksi** (`post_notes`) hanya terlihat di admin. Peserta artikel mendapat notifikasi saat ada catatan baru.
- Daftar artikel punya tab "Ditugaskan ke saya". Pengguna tanpa `posts.edit_any` melihat artikel tempat ia menjadi penulis, penulis pendamping, atau reviewer.

### Jenis konten kustom
- `content_types` mendefinisikan jenis konten (key = awalan URL) dan daftar field-nya dalam `fields` (jsonb).
  - Jenis field: teks, teks panjang, angka, tanggal, URL, email, gambar (disimpan sebagai URL), pilihan, dan ya/tidak.
  - Validasinya ada di `src/modules/entries/fields.ts`.
- `entries` berisi judul, konten, ringkasan, gambar unggulan, SEO, jadwal, dan nilai field.
- URL publik:
  - `/<key>` menampilkan arsip, kalau `has_archive` aktif.
  - `/<key>/<slug>` menampilkan entri.
  - Keduanya di-resolve di `[...slug]/page.tsx` **setelah** halaman dan artikel, jadi konten lama tidak pernah tertimpa. Key yang dipakai sistem ditolak.
- Entri dirender dengan template `Page` dan `Listing` dari tema aktif. Field tampil sebagai `<dl class="cms-fields">` (sudah di-escape) di atas konten.
- Izin: `types.manage` untuk mendefinisikan jenis, `entries.manage` untuk mengisi entri. Entri ikut di sitemap, pratinjau (`/preview/entry/[id]`), dan backup.
- Field kustom hanya tersedia untuk jenis konten kustom. Artikel dan halaman biasa belum memilikinya.

### API publik & webhook
- `GET /api/v1/...` (`src/app/api/v1/[...path]/route.ts`) hanya bisa membaca, dan hanya konten yang sudah terbit.
  - Endpoint: `site`, `posts`, `pages`, `categories`, `tags`, `types`, `entries/<jenis>`.
  - Mati secara bawaan; diaktifkan di **API & Webhook** (izin `api.manage`).
  - Autentikasi dengan `Authorization: Bearer <key>` atau `X-API-Key`. Kunci hanya ditampilkan sekali, dan yang disimpan di database hanya hash SHA-256-nya.
  - Akses tanpa kunci dan CORS bisa diatur. Batasnya 120 permintaan per menit.
- Webhook (`src/lib/webhooks.ts`) dikirim lewat `after()` untuk peristiwa:
  - artikel, halaman, dan entri yang terbit, diperbarui, atau dihapus;
  - komentar baru;
  - pesan kontak baru.
- Setiap kiriman ditandatangani `X-CMS-Signature: sha256=<HMAC body>`.
  - URL ke jaringan internal (loopback, privat, link-local) dan redirect ditolak.
  - Webhook dimatikan otomatis setelah 20 kali gagal berturut-turut.
- API key dan webhook **tidak** ikut backup, karena berisi rahasia.

### Plugin bawaan
- Halaman **Plugin** menyalakan atau mematikan fitur tambahan per situs (grup pengaturan `plugins`). Plugin ditulis di kode; tidak ada unggahan plugin.
- Plugin konten (`src/lib/plugins.ts`, dipanggil `applyContentPlugins` di `render.tsx`):
  - **Daftar isi**: dibuat dari H2/H3 bila jumlahnya mencapai batas minimum. Dilewati di tema Tekno, yang punya daftar isi sendiri.
  - **Baca juga**: tautan di akhir artikel ke artikel terbaru yang **berkategori sama** (`getReadAlso`) dan berbahasa sama. Judul dan jumlahnya bisa diatur. Kategori induk dan anak dianggap berbeda. Artikel yang sudah tampil di sini tidak diulang di "Artikel terkait".
  - **Tombol bagikan**: jaringan bisa dipilih.
  - **Tautan luar di tab baru**: menambahkan `rel="noopener noreferrer"`.
- Plugin di browser (`src/components/site/site-plugins.tsx`): bilah progres baca, tombol "Salin" di blok kode, tombol ke atas, dan zoom gambar.

### Blok pakai ulang
- Tabel `reusable_blocks` (izin `blocks.manage`). Setiap blok punya kode unik per situs.
- Di konten, tulis `[blok:kode]`; editor punya tombol **Sisipkan blok**.
  - `expandBlocks()` mengganti kode itu saat render dan di API.
  - Blok di dalam blok tidak diperluas (mencegah loop).
  - Blok yang tidak ada dirender kosong.
- Widget jenis **Blok** menampilkan satu blok di sidebar/footer.
- Blok ikut backup.

### Multibahasa
- Kolom `language` dan `translation_group` (UUID acak) di `posts` dan `pages`. Bahasa diaktifkan di halaman **Bahasa** (grup `languages`).
- Panel **Bahasa** di editor memilih bahasa dan menghubungkan versi lain. Tombol **Buat terjemahan** membuka draf salinan yang sudah terhubung (`?translate=<id>`).
- Di situs:
  - konten dibungkus `lang`;
  - pemilih bahasa tampil di atas artikel;
  - `<link rel="alternate" hreflang>` dan `og:locale` dipasang.
- Nama bahasa di admin memakai tabel tetap (`src/lib/languages.ts`), karena `Intl.DisplayNames` berbeda antara Node dan browser.

### Newsletter
- Tabel `subscribers`, `newsletter_campaigns`, `newsletter_deliveries`; izin `newsletter.manage`; grup pengaturan `newsletter`.
- Berlangganan memakai **double opt-in**: form di bawah artikel dan di `/newsletter`, dengan honeypot, token form, dan rate limit. Jawabannya selalu sama, jadi form tidak membocorkan siapa yang sudah terdaftar.
  - Email konfirmasi menuju `/newsletter/konfirmasi`.
  - Konfirmasi lewat tombol (POST), supaya pemindai tautan di kotak masuk tidak ikut mengonfirmasi.
- Berhenti berlangganan:
  - lewat `/newsletter/berhenti`;
  - lewat header `List-Unsubscribe` + `List-Unsubscribe-Post` (satu klik, `POST /api/newsletter/unsubscribe`).
- Pengiriman (`src/modules/newsletter/service.ts`) berjalan di `after()`:
  - Satu baris `newsletter_deliveries` per pelanggan aktif.
  - Dikirim per gelombang (`batchSize`) dengan jeda (`batchDelaySeconds`) agar sesuai batas SMTP hosting.
  - Jika server restart di tengah jalan, tombol **Lanjutkan** meneruskan sisanya.
- Kirim otomatis saat artikel **pertama kali** terbit (sekali per artikel). Yang tidak dikirim otomatis:
  - terjemahan;
  - artikel saat belum ada pelanggan aktif.
- Admin: jumlah pelanggan, daftar, hapus, impor, ekspor CSV (`/api/newsletter/export`), tulis kampanye atau mulai dari artikel, serta kirim uji ke diri sendiri.
- Pelanggan ikut backup; kampanye tidak.

### Seri artikel
- Tabel `series`, ditambah `posts.series_id` dan `posts.series_part`. Penulis memilih atau mengetik nama seri di panel **Seri** editor; seri dibuat saat dipakai dan dihapus ketika tidak ada lagi artikel di dalamnya.
- Kotak "Seri: … Bagian x dari y" tampil di awal artikel bila seri punya minimal dua artikel terbit (`seriesHtml` di `src/lib/plugins.ts`).

### Pencarian
- `searchPublishedPosts` di `src/modules/public/queries.ts`, dipakai `/search`, `/api/search`, dan API publik. Setiap kata harus cocok; urutannya menurut relevansi: judul, lalu tag/kategori, ringkasan, dan isi (tanpa tag HTML).
- Bila tidak ada hasil, kata dikoreksi ke kata terdekat dari judul, tag, dan kategori (`src/lib/search.ts`: 1 huruf salah untuk kata 4–7 huruf, 2 untuk 8 huruf ke atas). Setelah itu dicari artikel yang memuat salah satu kata.
- Tidak memerlukan ekstensi Postgres, jadi berjalan di shared hosting.

### Editor (Tiptap)
`src/components/editor/` memakai StarterKit v3 (heading 1–6, mark, list, quote, code, link, underline), node custom `figure` (gambar dengan caption) dan `callout`, stabilo, pangkat/indeks, perataan teks, akordeon (`<details>`), YouTube, tabel, dan placeholder. Editor juga punya mode sumber HTML, impor Markdown (`tiptap-markdown`), penghitung kata, dan autosave dengan debounce.

## 6. Media

`POST /api/media` → `src/modules/media/service.ts`:
1. Batas ukuran dan tipe file dicek dengan **magic bytes**, bukan dari ekstensi atau MIME dari klien.
2. Gambar raster dikonversi ke **WebP** (maksimal 2400px), dan dibuatkan varian 320/640/1024/1600 px. GIF disimpan apa adanya agar animasinya tetap jalan. SVG ditolak.
3. Berkas disimpan lewat driver `storage`:
   - `local`: disimpan di `UPLOAD_DIR` dan disajikan oleh `/uploads/[...path]` dengan cache immutable. Path traversal diblokir.
   - `s3`: disimpan di bucket S3-compatible, dan URL publiknya diambil dari `S3_PUBLIC_URL`.

### Folder media
`media_folders` membentuk pohon folder. `media.folder_id` bersifat opsional; kalau folder dihapus, isinya dipindah ke folder induk. Pengguna tanpa `media.manage_any` hanya bisa memindahkan berkas miliknya sendiri. Folder ikut backup.

### Foto profil

Pengguna mengganti fotonya sendiri di **Profil**. Admin dengan izin `users.manage` juga bisa mengganti foto pengguna lain lewat dialog edit di **Pengguna**, tetapi hanya untuk pengguna di situs yang sama dengan role yang tidak lebih tinggi. Hanya super admin yang bisa mengubah foto super admin lain.

- **Editor** (`src/components/admin/avatar-editor.tsx`): pilih atau seret foto. Di browser, foto dipotong persegi (geser, zoom dengan slider atau scroll, putar 90°) menjadi 512×512 sebelum di-upload, jadi file yang dikirim kecil (aman untuk batas 4 MB di Vercel).
- **API** `POST /api/profile/avatar` (multipart `file`, opsional `userId`) dan `DELETE /api/profile/avatar?userId=`. Server memvalidasi gambar dengan sharp, menyimpannya ulang sebagai WebP 512×512 di `avatars/<userId>/<acak>.webp` lewat driver storage (lokal/S3), memperbarui `users.avatar_url`, menghapus file foto lama, dan mencatat ke log aktivitas. Batasnya 20 kali per 10 menit per pengguna.
- **Tampilan:** foto tampil di topbar admin, daftar pengguna, kotak penulis artikel, halaman penulis, dan footer tema (pemilik situs). Tanpa foto, yang tampil inisial nama (`UserAvatar`).

### Iklan (Google AdSense)

Diatur di **Pengaturan → Iklan** (grup setting `ads`, izin `settings.manage`). Kode: `src/lib/ads.ts` (aturan penempatan), `src/modules/public/ads.ts` (konfigurasi per request), `src/components/site/ad-slot.tsx` dan `adsense-loader.tsx`.

- **Posisi:** Auto ads; unit manual sebelum isi, di dalam artikel (setiap N paragraf, maksimal M, hanya di artikel dengan minimal sekian kata), setelah isi, di bawah daftar artikel, dan di sidebar. Unit Display memakai `data-ad-format="auto"` + `data-full-width-responsive`. Unit di dalam artikel memakai In-article `fluid`. Semua responsif.
- **Kepatuhan kebijakan:** skrip AdSense hanya dimuat di halaman berisi konten (artikel, halaman statis jika diaktifkan, daftar artikel), tidak di pencarian, 404, pratinjau, atau admin. Jadi Auto ads pun tidak muncul di sana. Iklan dalam artikel tidak memecah list, kutipan, atau tabel, dan tidak ditaruh tepat di akhir teks. Label hanya "Iklan/Advertisement" atau "Tautan Bersponsor/Sponsored Links". Sidebar berhenti sticky saat berisi iklan. Iklan disembunyikan untuk pengguna yang login (mencegah klik tidak valid). Per artikel atau halaman, iklan bisa dimatikan lewat panel SEO ("Matikan iklan di halaman ini"), disimpan di `seo.noAds`.
- **Privasi:** opsi iklan non-personalisasi (`requestNonPersonalizedAds`). Untuk pengunjung EEA/UK/Swiss wajib memakai CMP bersertifikat Google, yang paling mudah lewat AdSense → Privasi & pesan.
- **`/ads.txt`** dibuat otomatis dari ID penayang ditambah baris tambahan.
- **Mode development** (`next dev`): yang tampil kotak placeholder bergaris, dan skrip Google tidak dimuat. Iklan asli hanya muncul di build produksi pada domain yang sudah disetujui AdSense.

### Backup & Restore

Menu **Sistem → Backup & Restore** (hanya administrator dan super admin). Kode ada di `src/modules/backup/service.ts`, dengan route `/api/backup/download`, `/api/backup/restore`, dan `/api/backup/saved`.

- **Format:** satu ZIP berisi `manifest.json` (format, versi, jumlah, dan daftar file), `data.json` (semua baris milik situs: artikel, halaman, revisi, kategori, tag, relasinya, media, komentar, menu dan itemnya, widget, pengaturan, pengaturan tema, redirect, statistik harian, serta data penulis), dan `files/<key>` (semua file storage yang dirujuk data, termasuk media dan variannya, avatar, logo, dan gambar di dalam konten).
- **Tidak ikut diekspor:** kata sandi pengguna dan kata sandi SMTP. Saat restore, kata sandi SMTP situs saat ini dipertahankan. Domain situs dan log aktivitas juga tidak diekspor, karena spesifik untuk tiap instalasi.
- **Restore** dicek dulu lewat dry run (ringkasan isi arsip), lalu dijalankan setelah konfirmasi "PULIHKAN":
  1. Kondisi saat ini disalin otomatis ke `BACKUP_DIR` (default `./storage/backups/<siteId>/`, di luar folder publik).
  2. File dikembalikan ke storage. URL yang berubah (mis. pindah dari lokal ke S3) ditulis ulang di seluruh data.
  3. Penulis dicocokkan lewat email atau username. Yang belum ada dibuat sebagai akun yang belum bisa login, dengan role yang tidak melebihi role admin yang melakukan restore dan tidak pernah super admin.
  4. Seluruh isi situs diganti dalam **satu transaksi**, dengan semua ID dibuat ulang. Jadi backup bisa dipulihkan ke situs yang sama, situs lain, atau server lain. Kalau gagal, data lama tidak berubah.
  5. File media lama yang tidak ada di backup dihapus.
- **Backup otomatis** (`src/modules/backup/auto.ts`, kartu di halaman yang sama, grup pengaturan `backup`), dijalankan oleh cron:
  - Bawaannya aktif: setiap hari jam 02.00 zona waktu situs, menyimpan 7 backup terbaru. Backup pertama dibuat begitu cron berjalan.
  - Hasilnya `BACKUP_DIR/<siteId>/terjadwal-*.zip`. Hanya file berawalan ini yang dipangkas; salinan sebelum restore tidak.
  - Media dilewati kalau totalnya lebih dari 150 MB, karena arsip dibuat di memori.
  - Percobaan terakhir dicatat di `auto-status.json`, jadi jadwal bertahan setelah restart. Kalau gagal, dicoba lagi paling cepat satu jam kemudian. Percobaan yang terputus (proses dimatikan hosting) diulang tanpa media.
  - Salinan email (opsional) selalu data saja dan dilewati kalau lebih dari 14 MB. Hanya role level 80 ke atas yang bisa mengubah pengaturan ini.
  - Kegagalan pertama dikirim sebagai notifikasi kategori "Masalah sistem".
- **Batas:** arsip diproses di memori dan maksimal 2 GB setelah diekstrak. Route `/api/backup/*` dikecualikan dari proxy supaya upload tidak terpotong batas buffer proxy 10 MB. Di Vercel, upload dibatasi sekitar 4,5 MB, jadi gunakan backup "data saja" atau lakukan restore di VPS.

### Email & reset kata sandi

- **Pengiriman:** `src/lib/mail.ts` (nodemailer) memakai **Pengaturan → Email (SMTP)** milik situs. Kalau kosong, dipakai variabel `SMTP_URL` (+ `MAIL_FROM`). Kalau keduanya kosong, di development email hanya dicetak ke log server, sedangkan di production fitur email menolak dengan pesan yang jelas. Tombol **Kirim email uji** mengirim email ke admin yang sedang login.
- **Lupa kata sandi:** halaman `/<ADMIN_LOGIN_PATH>/lupa-sandi` dan `/<ADMIN_LOGIN_PATH>/reset` (di-rewrite proxy ke `/login/lupa-sandi` dan `/login/reset`, sehingga `/login/...` tetap 404).
  - Link berupa token `userId.kedaluwarsa.HMAC` yang ditandatangani dengan `AUTH_SECRET`. Isi HMAC mencakup hash kata sandi saat ini, jadi link berlaku 60 menit, hanya sekali pakai, dan batal otomatis kalau kata sandi diganti. Tidak perlu tabel database.
  - Jawaban selalu sama, terdaftar atau tidak. Email dikirim setelah respons (`after()`), sehingga waktu respons tidak membocorkan email mana yang terdaftar.
  - Batas permintaan: 5 per IP per 15 menit, dan 3 email per akun per jam. Mengatur kata sandi baru dibatasi 10 percobaan per IP per 15 menit.
  - Alamat di link diambil dari URL situs (Pengaturan → Umum, domain utama, atau `APP_URL`), tidak pernah dari header Host, untuk mencegah host header poisoning.
  - Semua permintaan dan reset tercatat di Log Aktivitas.
- **Admin:** di dialog edit pengguna ada tombol **Kirim link reset sandi**, berguna untuk akun hasil restore atau import yang belum punya kata sandi.
- **Notifikasi komentar:** komentar baru (selain spam) diemailkan ke penulis artikel (bisa dimatikan) dan ke alamat tambahan opsional di Pengaturan → Komentar. Komentar yang menunggu moderasi menyertakan link ke halaman moderasi.

### Import dari Blogger

Kartu **Import dari Blogger** di halaman Backup & Restore. Kode ada di `src/modules/import/blogger-parse.ts` (pembaca XML) dan `src/modules/import/blogger.ts` (importer), dengan route `/api/import/blogger`.

- **Format yang didukung:** file backup Blogger lama (`.xml`, jenis entri dari `category scheme=…#kind`, draf dari `app:draft`, komentar dari `thr:in-reply-to`) dan format baru / Google Takeout (`feed.atom` dengan `blogger:type`, `blogger:status`, `blogger:filename`, `blogger:parent`). Template, pengaturan, dan entri yang terhapus dilewati.
- **Alur:** unggah file, lalu tampil ringkasan (belum ada yang ditulis). Hasil parse disimpan sementara di `BACKUP_DIR/<siteId>/imports/`. Setelah klik "Mulai import", entri diproses 8 per request dengan progress bar, jadi blog besar tidak terkena batas waktu. Import bisa dihentikan dan dijalankan lagi.
- **Tidak ada duplikat:** setiap entri ditandai `seo.importSource = "blogger:<id>"`, dan entri yang sudah ada dilewati.
- **Pemetaan:**
  - Slug diambil dari URL lama, dan dibuat unik.
  - Konten disaring `sanitizeContent`, jadi skrip dan atribut berbahaya dibuang.
  - Label menjadi kategori, tag, atau keduanya.
  - Komentar menjadi teks biasa, tanpa link di nama, dengan balasan tetap bersarang. Komentar spam tidak diimpor.
  - Penulis dipilih dari anggota situs.
- **Gambar:** hanya diunduh dari host gambar Google (`*.googleusercontent.com`, `*.blogspot.com`, `*.ggpht.com`), termasuk saat mengikuti redirect, untuk mencegah SSRF. Versi ukuran penuh (`/s1600/`) yang diambil, lalu diproses seperti upload biasa (WebP + varian). Gambar pertama menjadi gambar unggulan. Gambar yang gagal diunduh tetap memakai URL aslinya.
- **Redirect 301:** URL lama (`/2024/05/judul.html`, `/p/laman.html`, `/search/label/X`) diarahkan ke URL baru lewat Redirect Manager.

## 7. SEO

- `src/modules/seo/metadata.ts` menghasilkan `Metadata` Next.js: title template, description, canonical, Open Graph, Twitter card, dan robots (noindex/nofollow per konten maupun global). Verifikasi Search Console juga ditangani di sini.
- JSON-LD yang dihasilkan: `BlogPosting` + `BreadcrumbList` di artikel, dan `WebSite` + `SearchAction` + `Organization` (logo, akun sosial) di beranda. Akordeon tanya jawab (`<details class="faq">`) menghasilkan `FAQPage`.
- **Pemeriksa tautan rusak** (`src/modules/links/service.ts`, kartu di SEO & Redirect): memeriksa tautan dan gambar di artikel/halaman terbit, seminggu sekali lewat cron atau manual.
  - Tautan internal dicek ke database dan penyimpanan. Tautan luar diminta dengan HEAD lalu GET, 5 sekaligus, batas waktu 10 detik, maksimal 2.000 tautan per situs.
  - Alamat jaringan internal ditolak, termasuk lewat pengalihan. Jawaban 401/403/429 tidak dianggap rusak karena biasanya menolak bot.
- `/sitemap.xml`, `/robots.txt`, dan `/feed.xml` (RSS 2.0) dibuat per situs.
- Kategori dan tag tanpa artikel terbit diberi `noindex` dan tidak masuk sitemap. Begitu ada artikel, keduanya otomatis kembali.
- **Satu alamat** (`src/lib/canonical-host.ts`): `www.contoh.com` dan `contoh.com` dialihkan (308) ke yang tertulis di Pengaturan → URL website. Jangan pasang pengalihan sebaliknya di hosting, karena keduanya akan saling mengalihkan tanpa henti.
- **Gambar di dalam artikel** (`src/modules/media/responsive.ts`) mendapat `srcset`, ukuran, dan lazy loading saat halaman dirender; isi artikel di database tidak diubah.
- **Redirect manager:** redirect 301 dikirim sebagai HTTP **308** dan 302 sebagai **307** (perilaku `permanentRedirect`/`redirect` di Next.js). Mesin pencari memperlakukannya setara. Redirect dicek hanya ketika route publik tidak menemukan konten, jadi tidak membebani request lain.
- **Slug berubah** (`src/modules/seo/auto-redirect.ts`): mengganti slug artikel, halaman, konten kustom, kategori, atau tag yang sudah tampil otomatis membuat redirect 301 dari alamat lama. Ganti slug berkali-kali tetap satu langkah, dan kembali ke slug awal tidak membuat putaran. Draf tidak dibuatkan redirect.
- Saran internal link (`internal-links.ts`) mencari artikel lain yang judulnya relevan untuk ditautkan.
- Editor menampilkan pratinjau SERP beserta penghitung panjang title dan description.

## 8. Sistem tema

Tema bawaan ada di `src/themes/<key>/index.tsx` dan mengekspor `ThemeModule` (`src/themes/types.ts`):

```ts
{ manifest, Layout, Home, Listing, Single, Page, Author, NotFound, Categories? }
```

Tema bawaannya adalah `default` (Aurora), `magazine` (Headline), `minimal` (Paper), dan `tekno` (Tekno). `Categories` bersifat opsional: ia merender halaman `/category`, dan jika tema tidak menyediakannya, dipakai template bawaan dari `shared/templates.tsx`.

Data yang tersedia bagi tema:
- `site.directory`: kategori beserta jumlah artikelnya, tag populer, 4 artikel terbaru, pemilik situs (penulis dengan artikel terbanyak), dan total artikel. Datanya di-cache per request.
- `post.readingMinutes` pada setiap kartu artikel, dihitung di SQL.
- `ListingProps.total` dan `ListingProps.kind` (`home`, `category`, `tag`, `search`, `archive`, `author`).
- `SinglePostProps.adjacent`: artikel sebelum dan sesudah. Data `author` juga kini memuat `bio` dan `avatarUrl`.

Pengaturan tema tambahan:
- `colorMode` (`system`, `dark`, `light`): mode warna awal untuk pengunjung baru. Diterapkan oleh skrip kecil di `ThemeStyle`, dan pilihan pengunjung lewat toggle tetap diutamakan.
- `heroBadge`, `heroTitle`, `heroDescription`: teks hero beranda. Kata yang diapit `*bintang*` di `heroTitle` diwarnai.

**Tekno** (`src/themes/tekno/`): punya pilihan palet di **Tampilan → Kustomisasi → Palet warna** (`palettes.ts`): Grafit & Teal (bawaan, dari Radix Colors), Nord, Mocha (Catppuccin), dan Navy (lama). Semua token warna lolos kontras WCAG AA.
- `index.tsx` berisi template dan CSS tema. Di beranda, artikel terbaru yang punya gambar (dari tiga artikel teratas) tampil besar lewat `LeadPosts`, dua lainnya di sampingnya, dan sisanya di grid. `heroBadge` hanya tampil bila berbeda dari nama situs.
- `parts.tsx` berisi bagian yang dirender server: kartu (gambar 16:9 tampil utuh), `MetaPath` (keterangan bergaya jalur folder, `Kategori / tanggal / menit`), header halaman, pagination, dan footer.
- Warna aksen hanya dipakai untuk tombol utama, tautan, dan posisi aktif. Label ditulis dengan huruf biasa, tanpa gradasi dan efek cahaya.
- `client.tsx` berisi menu dengan penanda halaman aktif dan dropdown kategori otomatis untuk item menu `/category`, popup pencarian (⌘K / Ctrl+K / `/`, memakai `GET /api/search?q=`), dan daftar isi lengket.
- `visual.ts` memetakan kategori ke warna dan ikon berdasarkan kata kunci slug atau nama.

Popup dan menu mobile dirender lewat portal ke `<body>`, karena `backdrop-filter` pada header membuat elemen `position: fixed` di dalamnya terkurung di area header. Konfigurasi tiap situs (warna, font, header, layout beranda, sidebar, footer, CSS kustom) divalidasi dengan `themeConfigSchema` dan disimpan di `theme_settings`. Nilainya digabung di atas `manifest.defaults`.

**Menambah tema kode baru:** buat folder `src/themes/<key>/`, ekspor `ThemeModule`, lalu daftarkan di `src/themes/registry.tsx` dan `src/themes/manifests.ts`. Tema akan tercatat otomatis di tabel `themes` saat halaman Admin → Tema dibuka (tidak perlu `db:seed`).

**Unggah tema (JSON):** demi keamanan, tema yang diunggah bersifat deklaratif dan tidak boleh berisi kode yang dieksekusi. Tema ini memperluas salah satu tema bawaan:

```json
{
  "key": "senja",
  "name": "Senja",
  "version": "1.0.0",
  "description": "Nuansa oranye hangat",
  "author": "Tim Desain",
  "baseTheme": "default",
  "defaults": {
    "primaryColor": "#ea580c",
    "accentColor": "#f59e0b",
    "headingFont": "serif",
    "homepageLayout": "grid",
    "customCss": ".site-header{backdrop-filter:blur(8px)}"
  }
}
```

**Preview tema:** `/api/theme-preview?key=<key>` (keluar: `?exit=1`) memasang cookie `cms_theme_preview`. Cookie ini hanya berlaku untuk pengguna yang memiliki izin `themes.manage`. Selama preview aktif, situs menampilkan banner untuk keluar dari mode preview.

### Zoom gambar di konten

`src/components/site/image-lightbox.tsx` dipasang sekali di layout situs (`app/(site)/layout.tsx`). Komponen ini menangkap klik pada gambar di dalam `.prose-cms` lewat event delegation, jadi berlaku untuk semua tema (kode maupun JSON) tanpa mengubah template. Tema baru cukup merender konten artikel/halaman di elemen berkelas `prose-cms`.

- Gambar dibuka layar penuh dan diperbesar sampai memenuhi layar (maksimal 4×).
- Klik gambar atau tombol `Z`/`+` untuk zoom (2× ukuran layar, atau ukuran asli kalau lebih besar). Area yang ter-zoom bisa digeser dengan drag atau scroll.
- Beberapa gambar dalam satu konten membentuk galeri: tombol ‹ ›, panah ←/→, atau geser di layar sentuh.
- Untuk menutup: klik area hitam, tombol ×, `Esc`, atau geser ke bawah di layar sentuh.
- Keterangan diambil dari `<figcaption>`. Atribut `title` hanya dipakai kalau berupa kalimat, bukan nama file.
- Gambar yang dibungkus link ke halaman lain tetap berfungsi sebagai link. Gambar kecil (lebar < 120 px) dan elemen di dalam `[data-no-zoom]` tidak di-zoom.

## 9. Menu, widget, komentar, pengaturan

- **Menu:** item bisa bersarang dua level dan diurutkan dengan dnd-kit. Lokasinya `header` dan `footer`. Tautan bisa mengarah ke artikel, halaman, kategori, tag, atau URL kustom.
- **Widget:** area `sidebar` dan `footer`. Tipe yang tersedia: search, recent_posts, popular_posts, categories, tags, social, dan html (disanitasi).
- **Komentar:** dilindungi honeypot, rate limit per IP, daftar kata blokir (juga mencocokkan IP), dan opsi wajib moderasi. Pengaturan → Anti-spam menambah: token waktu-isi bertanda tangan (`src/lib/antispam.ts`, form yang dikirim terlalu cepat jadi spam), batas jumlah tautan, penolakan komentar duplikat 24 jam, auto-setujui komentator yang pernah disetujui, dan Cloudflare Turnstile opsional (secret key disamarkan seperti password SMTP dan dikosongkan di backup). Status komentar: `pending`, `approved`, `spam`, atau `trash`. Admin bisa membalas langsung.
- **Form kontak:** halaman bertemplate "Kontak" menampilkan form (`src/components/site/contact-section.tsx`) dengan pengecekan anti-spam yang sama plus rate limit 3 pesan/10 menit per IP. Pesan disimpan di `contact_messages` (new/read/archived/spam), dikirim ke email Pengaturan → Form Kontak (Reply-To = pengirim), dan dikelola di Admin → Pesan (izin `messages.manage`). Pesan kontak belum ikut backup.
- **Notifikasi:** tabel `notifications` per pengguna, lonceng di topbar (polling 60 dtk), halaman /admin/notifications, disimpan 90 hari. `notify()` di `src/modules/notifications/service.ts` mengirim ke daftar user atau ke semua pemegang izin, dan juga email sesuai preferensi per kategori (keamanan, review, pesan, komentar) yang diatur di Profil → Keamanan. Pemicu: komentar menunggu moderasi, artikel dikirim untuk review, artikel review disetujui, pesan kontak, dan peristiwa keamanan akun.
- **Pengaturan** (`src/lib/settings-schema.ts`) dikelompokkan menjadi general, reading, writing, comments, antispam, contact, smtp, social, analytics (GA4/GTM), seo, dan code (injeksi head/body). Password SMTP tidak pernah dikirim balik ke klien.

## 10. Keamanan

- Password di-hash dengan bcrypt (cost 12). Login dibatasi 8 percobaan per 15 menit untuk setiap kombinasi IP dan identitas, dan pembandingannya waktu-konstan agar tidak membocorkan apakah akun ada.
- Akun dikunci 15 menit setelah 10 kali gagal login berturut-turut (pemilik akun diberi notifikasi).
- Verifikasi dua langkah (TOTP, RFC 6238) opsional per akun di Profil → Keamanan, dengan 10 kode cadangan (disimpan sebagai hash). Secret dienkripsi AES-256-GCM dengan kunci turunan `AUTH_SECRET`, jadi **mengganti `AUTH_SECRET` mematikan 2FA semua akun** (pengguna perlu reset lewat admin atau `npm run reset-password`). Admin dengan `users.manage` bisa mematikan 2FA pengguna yang kehilangan ponsel.
- Session memakai JWT Auth.js dengan cookie httpOnly, tetapi setiap JWT terikat ke baris `user_sessions`. Mengeluarkan perangkat, mengganti/mereset kata sandi, atau logout mencabut baris itu, dan JWT-nya ditolak dalam ≤30 detik (cache per proses). Login dari perangkat baru memicu notifikasi. Server Actions sudah dilindungi dari CSRF oleh pengecekan Origin bawaan Next.js.
- SQL injection dicegah karena semua query diparameterisasi (Drizzle). Pada `sql` mentah, nilai juga dikirim sebagai parameter.
- Pencegahan XSS:
  - Konten disanitasi saat disimpan.
  - JSON-LD di-escape.
  - Custom HTML/JS hanya bisa diisi peran tertinggi.
- Header keamanan diatur di `next.config.ts`: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, dan `Permissions-Policy`.
- **Content-Security-Policy** (`src/lib/csp.ts`, dipasang oleh `src/proxy.ts`):
  - Admin dan login: script hanya dari situs sendiri, dan data hanya bisa dikirim ke situs sendiri.
  - Situs publik: script HTTPS mana pun diizinkan, karena pemilik bisa memasang Analytics, AdSense, Turnstile, atau kode sendiri. Plugin, pembajakan `<base>`, dan pemasangan situs di frame milik situs lain tetap diblokir.
  - Script inline masih diizinkan, jadi CSP ini bukan pengganti sanitasi. `CSP=off` di environment mematikannya.
- Rahasia hanya dibaca dari environment variable.

### Alamat admin kustom

Isi dua variabel lalu restart aplikasi:

| Variabel | Contoh | Fungsi |
|---|---|---|
| `ADMIN_PATH` | `ruang-kerja-8c1f2a9d` | alamat dasbor (pengganti `/admin`) |
| `ADMIN_LOGIN_PATH` | `pintu-4be07c13` | alamat form login (pengganti `/login`) |

Kalau terisi:

- `/admin/*` dan `/login` **selalu** menampilkan halaman 404 biasa milik situs, juga bagi admin yang sudah login. Begitu pula `/api/auth/signin` dan `/api/auth/error`.
- `/<ADMIN_PATH>/*` menampilkan 404 kepada pengunjung tanpa cookie sesi. Halaman admin juga tetap memeriksa sesinya sendiri: cookie palsu atau kedaluwarsa hasilnya 404, bukan pengalihan ke halaman login (`sendToLogin()` di `src/lib/rbac.ts`).
- Logout mengarah ke beranda.

**Cara kerja.** Di dalam kode, rute tetap berada di `app/admin` dan `app/login`. `src/proxy.ts` meneruskan alamat kustom ke rute internal itu (rewrite, URL di browser tidak berubah) dan menyembunyikan alamat aslinya. Semua tautan, `redirect()`, dan `router.push()` ke area admin memakai `adminUrl("/admin/...")` dari `src/lib/admin-path.ts`. Di sisi klien, alamat dasar dikirim oleh layout admin lewat `window.__cmsAdminBase` (hanya ke admin yang sudah login). **Saat menambah halaman admin baru, selalu bungkus tautannya dengan `adminUrl()`.** `revalidatePath("/admin/...")` tidak perlu dibungkus karena memakai path internal.

Dua hal yang perlu diketahui saat mengubah kode di area ini:

- **Proxy berjalan dua kali di produksi.** Untuk path hasil rewrite (misalnya `/login`), proxy dipanggil lagi. Rewrite internal karena itu membawa header `x-cms-rewrite` berisi token acak per proses, supaya putaran kedua tidak menyembunyikannya. Pengunjung tidak bisa menebak token ini.
- **Jangan `redirect()` ke halaman admin dari server action.** Next.js merender tujuan redirect server action secara internal tanpa melewati proxy, sehingga `/<ADMIN_PATH>` menjadi 404 pada muatan pertama. Login dan ganti situs karena itu mengembalikan hasil, lalu browser memuat ulang halaman dengan `window.location.assign(adminUrl(...))`. Redirect dari halaman (bukan action) aman, karena menjadi redirect HTTP biasa.

Variabel bisa diisi salah satu saja. Nilai tidak valid (kurang dari 6 karakter, karakter selain huruf/angka/`-`/`_`, nama sistem seperti `admin`/`api`, atau kedua nilai sama) diabaikan disertai peringatan di log. Kosongkan keduanya untuk kembali ke `/admin` dan `/login`.

Fitur ini menyamarkan alamat, bukan pengganti keamanan. Password kuat dan batas percobaan login tetap jadi perlindungan utamanya.

### Catatan produksi

- **Pemeriksaan konfigurasi:** `src/instrumentation.ts` → `src/lib/env-check.ts` berjalan sekali saat server produksi start. Masalah fatal menghentikan start dengan pesan jelas, masalah ringan dicatat sebagai peringatan. Pemeriksaan bisa dilewati dengan `CMS_SKIP_ENV_CHECK=1` (hanya untuk keadaan darurat).
- **Health check:** `GET /api/health` menjalankan `select 1` ke database dan menjawab `200` atau `503`. Dipakai oleh healthcheck Docker.
- **Koneksi database lazy:** `db` di `src/db/index.ts` adalah Proxy yang membuka koneksi pada query pertama. `next build` karena itu tidak menyentuh database. Untuk PGlite, koneksi ditutup rapi saat menerima SIGINT/SIGTERM.
- **Rate limit:** `rateLimit()` sekarang async. Defaultnya memori (benar untuk satu proses). Kalau `UPSTASH_REDIS_REST_URL`/`TOKEN` (atau `KV_REST_API_*`) diisi, counter disimpan di Upstash Redis sehingga berlaku untuk banyak instance (Vercel). Kalau Redis gagal dihubungi, limiter kembali ke memori.
- **Paket standalone:** `npm run build:standalone` (`scripts/package-standalone.mjs`) menyalin `.next/standalone`, aset statis, `public/`, dan `drizzle/`, membundel `db/migrate.cjs` dan `db/seed.cjs` dengan esbuild, lalu membuat `dist/cms-standalone.tar.gz`. Symlink dari Turbopack disalin sebagai file biasa.
- **sharp:** `outputFileTracingIncludes` di `next.config.ts` menyertakan seluruh `node_modules/@img` dan `sharp`. Tanpa ini, tracer hanya membawa file `.node` tanpa pustaka libvips, sehingga upload gambar gagal di output standalone (Docker/cPanel).
- **Seed aman untuk produksi:** di luar localhost, seed menolak password admin bawaan. `SEED_DEMO_CONTENT=false` melewati konten contoh, dan host dari `APP_URL` didaftarkan sebagai domain situs.

## 11. Performa

- Gambar disajikan dalam format WebP dengan `srcset` responsif. `next/font` memuat font secara self-hosted.
- View artikel dihitung lewat beacon `/api/track`, yang menambah `view_count` dan `site_stats_daily` tanpa menghalangi render.
- Beacon yang sama mengisi `page_views_daily` (per path) dan `traffic_daily`, yang dipakai halaman **Statistik** (izin `analytics.view`).
  - Dimensi yang dicatat: referrer, kampanye UTM, perangkat, browser, OS, dan negara.
  - Negara diambil dari header CDN (`cf-ipcountry` dll.). Tanpa CDN, negara tidak tercatat.
  - Data yang lebih tua dari 400 hari dipangkas, dan statistik tidak ikut backup.
- **Cache data publik** (`src/lib/public-cache.ts`, `unstable_cache`):
  - Yang di-cache: pengaturan situs, pencarian situs berdasarkan domain, konfigurasi tema, daftar artikel, artikel, halaman, artikel terkait/sebelum-sesudah, kategori, menu, widget, dan direktori situs. Hasilnya dipakai bersama antar-request, disimpan di `.next/cache`.
  - Tidak di-cache: pencarian (`?q=`), pratinjau draf, komentar, dan seluruh admin kecuali pengaturan.
  - Setiap aksi admin memanggil `revalidate()` (pengganti `revalidatePath`), yang juga mengosongkan tag `public-content`. Perubahan dari admin langsung tampil.
  - Jaring pengaman: entri kedaluwarsa sendiri setelah 5 menit. Ini menangani perubahan di luar aplikasi (seed, SQL), jumlah view untuk urutan "populer", dan artikel terjadwal saat cron tidak berjalan.
  - Kunci cache memuat `BUILD_ID`, jadi setiap deploy mulai dengan cache kosong.
  - `unstable_cache` menyimpan JSON; `Date` dikodekan lalu dihidupkan kembali, sehingga tipe datanya sama dengan versi tanpa cache.
- **Cron** (`GET|POST /api/cron`, `src/modules/cron/service.ts`), dipanggil setiap 5 menit dari cron hosting. Perintah lengkap beserta tokennya ada di **Pengaturan → Tugas terjadwal**. Tokennya `CRON_SECRET`, atau, jika kosong, diturunkan dari `AUTH_SECRET`.
  - Artikel/halaman terjadwal yang waktunya lewat diubah menjadi `published`, lalu webhook, newsletter otomatis, catatan aktivitas, dan pengosongan cache dijalankan.
  - Kampanye newsletter yang macet di status "mengirim" dilanjutkan.
  - Backup otomatis yang sudah jatuh tempo dibuat (lihat Backup & Restore).
  - Pemeriksaan tautan mingguan dijalankan (lihat SEO).
  - Jalannya tidak tumpang tindih, dan hasil terakhir ditampilkan di halaman Pengaturan.
- Rate limiter dan cache saat ini berjalan in-memory per proses. Untuk menjalankan beberapa instance, ganti `src/lib/rate-limit.ts` dengan Redis (service-nya sudah disiapkan dalam bentuk komentar di `docker-compose.yml`).

## 12. Batasan yang diketahui

- Kode QR untuk 2FA belum dibuat; pengguna memasukkan kunci penyiapan secara manual atau mengetuk tautan `otpauth://` di ponsel.
- Input rule Markdown di Tiptap (misalnya mengetik `## ` lalu spasi) belum terverifikasi lewat otomasi browser. Tombol toolbar dan impor Markdown sudah diuji.
- Rate limiter in-memory belum dibagi antar instance (lihat bagian 11).
- Banyak label form belum dihubungkan ke input lewat `htmlFor`. Ini perlu dibenahi untuk aksesibilitas.
- Tema unggahan hanya bisa mengubah konfigurasi dan CSS, tidak bisa mengubah template (lihat bagian 8).
- Belum ada page builder visual. Yang ada adalah blok pakai ulang (`[blok:kode]`) dan widget.
- Multibahasa: beranda, arsip, pencarian, dan RSS menampilkan semua bahasa bercampur. URL tidak diberi awalan bahasa.
- Newsletter:
  - Artikel terjadwal baru dikirim otomatis setelah cron berjalan (lihat bagian 11). Tanpa cron, kirim manual lewat **Kampanye baru → Mulai dari artikel**.
  - Setiap email membuka koneksi SMTP baru.
  - Penanda "sedang dikirim" hanya ada di memori proses. Setelah restart, kampanye yang belum selesai diteruskan oleh cron atau tombol **Lanjutkan**.
- Plugin hanya plugin bawaan di kode, belum bisa mengunggah plugin.
