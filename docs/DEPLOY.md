# Panduan Deploy

Ada tiga cara menaruh CMS ini di internet. Pilih satu:

| Cara | Cocok untuk | Biaya kira-kira | Kesulitan |
| --- | --- | --- | --- |
| [A. VPS + Docker](#a-vps--docker-disarankan) | Hampir semua situs, termasuk multi-site | VPS 1–2 GB RAM | Sedang (sekali setup) |
| [B. Shared hosting cPanel](#b-shared-hosting-cpanel-misalnya-domainesia-nimbus) | Blog kecil, budget minim | Paket hosting dengan Node.js | Sedang |
| [C. Vercel](#c-vercel) | Tanpa server sendiri, trafik naik-turun | Gratis (non-komersial) / Pro | Mudah, tapi butuh 3 layanan tambahan |

PGlite (`DATABASE_URL=pglite:...`) **hanya untuk development**. Semua cara di bawah memakai PostgreSQL sungguhan.

---

## 1. Persiapan (untuk semua cara)

### Environment variable

Salin `.env.example` dan isi nilainya. Yang penting:

| Variabel | Wajib | Isi |
| --- | --- | --- |
| `DATABASE_URL` | ya (kecuali Docker) | `postgres://user:password@host:5432/nama_db` |
| `AUTH_SECRET` | ya | String acak, minimal 32 karakter (cara membuatnya ada di bawah) |
| `APP_URL` | ya | Alamat situs, misalnya `https://blogku.com` |
| `ADMIN_PATH` | sangat disarankan | Alamat dasbor rahasia, misalnya `ruang-kerja-8c1f2a9d` |
| `ADMIN_LOGIN_PATH` | sangat disarankan | Alamat login rahasia, misalnya `pintu-4be07c13` |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | saat pertama kali | Akun admin pertama. Password bawaan ditolak di server. |
| `SEED_DEMO_CONTENT` | tidak | `false` = mulai dengan situs kosong, tanpa artikel contoh |
| `STORAGE_DRIVER`, `UPLOAD_DIR`, `S3_*` | tidak | Tempat menyimpan gambar (lihat tiap cara) |

Membuat nilai acak di PowerShell (Windows):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

```powershell
node -e "console.log('ruang-kerja-' + require('crypto').randomBytes(4).toString('hex'))"
```

```powershell
node -e "console.log('pintu-' + require('crypto').randomBytes(4).toString('hex'))"
```

Simpan `AUTH_SECRET`, alamat admin, dan password database di password manager. **Jangan** pakai nilai contoh dari dokumen ini.

### Pemeriksaan otomatis saat start

Di mode produksi, server memeriksa konfigurasi saat start:

- **Fatal** (server tidak mau jalan, pesan diawali `[cms] Konfigurasi produksi belum benar`): `DATABASE_URL` kosong, `AUTH_SECRET` kosong/bawaan/pendek, variabel S3 tidak lengkap, atau PGlite/penyimpanan lokal dipakai di Vercel.
- **Peringatan** (server tetap jalan, pesan diawali `[cms] PERINGATAN`): `APP_URL` masih localhost, alamat admin belum disamarkan, dan sejenisnya.

Status server dan database bisa dicek di `https://domain-anda/api/health`. Hasilnya `{"ok":true,...}` kalau sehat. Alamat ini bisa dipakai untuk monitor uptime (UptimeRobot, BetterStack, dll).

---

## A. VPS + Docker (disarankan)

**Kebutuhan:** VPS Ubuntu 22.04/24.04 dengan RAM minimal 1 GB (2 GB lebih nyaman), akses root/SSH, dan domain.

### Langkah

1. **Arahkan domain** ke IP VPS: buat record `A` untuk `blogku.com` (dan `www` kalau perlu) di panel DNS.

2. **Pasang Docker** di VPS:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```

3. **Tambahkan swap kalau RAM ≤ 1 GB.** Build Next.js butuh memori besar:
   ```bash
   sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```

4. **Upload source code** ke VPS, misalnya ke `/opt/cms`, dengan `git clone` dari repository-mu atau `scp`/SFTP. Folder `node_modules`, `.next`, `.pglite*`, dan `storage` tidak perlu ikut.

5. **Buat `.env`:**
   ```bash
   cd /opt/cms
   cp .env.example .env
   nano .env
   ```
   Isi minimal `AUTH_SECRET`, `APP_URL`, `POSTGRES_PASSWORD`, `DOMAIN=blogku.com, www.blogku.com`, `ADMIN_PATH`, `ADMIN_LOGIN_PATH`, `SEED_ADMIN_EMAIL`, dan `SEED_ADMIN_PASSWORD`. `DATABASE_URL` tidak perlu diisi, karena Docker menyusunnya dari `POSTGRES_*`.

6. **Jalankan** (database + migrasi + aplikasi + HTTPS otomatis):
   ```bash
   docker compose --profile caddy up -d --build
   docker compose ps
   ```
   Kalau sudah punya Nginx sendiri, jalankan tanpa `--profile caddy` lalu arahkan proxy ke `127.0.0.1:3000`.

7. **Buka firewall** untuk SSH, HTTP, dan HTTPS saja:
   ```bash
   sudo ufw allow 22 && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
   ```

8. Buka `https://blogku.com/<ADMIN_LOGIN_PATH>` lalu login.

### Update ke versi baru

```bash
cd /opt/cms
git pull                     # atau upload ulang source code
docker compose --profile caddy up -d --build
```

Migrasi database berjalan otomatis lewat service `migrate`.

### Backup & restore

```bash
sh deploy/backup.sh                       # backups/db-<waktu>.sql.gz + uploads-<waktu>.tar.gz
crontab -e                                # backup otomatis setiap hari jam 03:00:
# 0 3 * * * cd /opt/cms && sh deploy/backup.sh >> backups/backup.log 2>&1
```

Salin folder `backups/` secara berkala ke tempat lain, misalnya laptop atau penyimpanan cloud. Backup yang hanya ada di server yang sama tidak menolong kalau servernya rusak.

Untuk restore (menimpa data saat ini, ada konfirmasi):

```bash
sh deploy/restore.sh backups/db-20270101-030000.sql.gz backups/uploads-20270101-030000.tar.gz
```

### Melihat log

```bash
docker compose logs -f app
```

---

## B. Shared hosting cPanel (misalnya DomaiNesia Nimbus)

**Kebutuhan:**
- Menu **Setup Node.js App** dengan Node.js **20.9 atau lebih baru**
- PostgreSQL
- Akses SSH/Terminal

Tanyakan ke support hosting kalau ragu. RAM 1 GB cukup untuk *menjalankan*, tetapi tidak untuk *build*. Karena itu build dilakukan di luar server.

### 1. Buat paket di Linux

Paket berisi modul gambar (sharp) untuk sistem operasi tempat build. Server hosting memakai Linux, jadi **build harus di Linux**, bukan Windows.

**Pilihan 1: GitHub Actions (tanpa install apa pun).** Push source code ke repository GitHub (boleh private). Workflow `.github/workflows/build.yml` lalu berjalan otomatis. Buka tab **Actions** → run terbaru → unduh artifact **cms-standalone**.

**Pilihan 2: WSL di Windows / komputer Linux:**
```bash
npm ci
npm run build:standalone
```
Hasilnya ada di `dist/cms-standalone.tar.gz`.

### 2. Buat database PostgreSQL

Di cPanel → **PostgreSQL Databases**: buat database, buat user, lalu tambahkan user ke database dengan semua hak akses. Biasanya `DATABASE_URL` jadi:

```
postgres://cpaneluser_cms:PASSWORD@localhost:5432/cpaneluser_cms
```

Kalau password mengandung karakter `@ : / ? #`, ganti password-nya atau encode karakter itu (misalnya `@` → `%40`).

### 3. Upload paket

Lewat **File Manager**, upload `cms-standalone.tar.gz` ke folder home (bukan `public_html`), lalu **Extract**. Hasilnya folder `~/cms-standalone`, yang boleh di-rename, misalnya jadi `~/cms`.

Buat juga folder untuk gambar **di luar** folder aplikasi, misalnya `~/cms-uploads`. Dengan begitu gambar tidak ikut terhapus saat update.

### 4. Setup Node.js App

Di cPanel → **Setup Node.js App** → **Create Application**:

- **Node.js version:** 20.x atau 22.x
- **Application mode:** Production
- **Application root:** `cms`
- **Application URL:** domainmu
- **Application startup file:** `server.js`
- **Environment variables:** tambahkan semua variabel dari bagian Persiapan. Paling sedikit `DATABASE_URL`, `AUTH_SECRET`, `APP_URL`, `AUTH_URL` (sama dengan `APP_URL`; tanpa ini login gagal karena Passenger meneruskan host internal server), `ADMIN_PATH`, `ADMIN_LOGIN_PATH`, `UPLOAD_DIR=/home/USERNAME/cms-uploads`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, dan `SEED_DEMO_CONTENT=false`.

Sebagai alternatif, salin `.env.example` di dalam folder aplikasi menjadi `.env` lalu isi di sana.

### 5. Siapkan database (lewat SSH/Terminal)

cPanel menampilkan perintah untuk masuk ke environment Node di halaman aplikasi, bentuknya seperti `source /home/USERNAME/nodevenv/cms/22/bin/activate && cd /home/USERNAME/cms`. Jalankan perintah itu, lalu:

```bash
node db/migrate.cjs && node db/seed.cjs
```

Kalau environment variable diisi lewat panel (bukan file `.env`), set juga di Terminal sebelum perintah di atas, misalnya `export DATABASE_URL='postgres://...'`, atau sementara buat file `.env`.

### 6. Start

Klik **Restart** di halaman aplikasi, lalu buka situsnya. Login di `https://domainmu/<ADMIN_LOGIN_PATH>`.

### Update ke versi baru

1. Buat paket baru (langkah 1).
2. Hentikan aplikasi (**Stop App**).
3. Hapus isi folder `~/cms` **kecuali** `.env` (kalau kamu memakainya), lalu extract paket baru ke sana.
4. Jalankan `node db/migrate.cjs` lewat Terminal. **Jangan dilewati**: tanpa migrasi terbaru, artikel dan editor gagal dimuat.
5. **Start App**.

Gambar aman karena disimpan di `UPLOAD_DIR` di luar folder aplikasi.

### Catatan

- **Backup:** pakai fitur backup cPanel, lalu cek bahwa database PostgreSQL dan folder `cms-uploads` ikut ter-backup.
- **Tanpa menu "Setup Node.js App":** kalau hosting hanya memberi PM2, jalankan:
  ```bash
  PORT=3000 HOSTNAME=127.0.0.1 pm2 start server.js --name cms
  ```
  Tanyakan ke support cara meneruskan domain ke port itu.
- **Batas resource:** aplikasi bisa dimatikan saat sepi. Kunjungan pertama sesudahnya terasa lebih lambat beberapa detik.

---

## C. Vercel

Vercel tidak punya disk permanen, jadi CMS butuh tiga layanan tambahan. Semuanya punya paket gratis:

| Kebutuhan | Layanan | Variabel |
| --- | --- | --- |
| Database | **Neon** (Vercel → Storage → Marketplace) atau Supabase | `DATABASE_URL` (pakai URL *pooled*), `DATABASE_POOL_MAX=1` |
| Gambar | **Cloudflare R2** (atau S3) | `STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` |
| Batas percobaan login | **Upstash Redis** (Vercel → Marketplace) | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (atau `KV_REST_API_*`, dibaca otomatis) |

### Langkah

1. **Push source code ke GitHub.**

2. **Buat database Neon,** sebaiknya di region Singapore, lalu salin connection string *pooled*.

3. **Buat bucket R2:**
   - Aktifkan akses publik (domain `r2.dev` atau custom domain). Domain itulah `S3_PUBLIC_URL`.
   - Buat API token dengan izin Object Read & Write.
   - Set `S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com` dan `S3_REGION=auto`.

4. **Isi tabel dan admin pertama dari komputermu** (sekali saja). Di PowerShell, di folder proyek:
   ```powershell
   $env:DATABASE_URL = "postgres://...neon.tech/neondb?sslmode=require"; $env:APP_URL = "https://blogku.com"; $env:SEED_ADMIN_EMAIL = "kamu@contoh.com"; $env:SEED_ADMIN_PASSWORD = "password-kuat-kamu"; $env:SEED_DEMO_CONTENT = "false"; npm run db:setup
   ```

5. **Import proyek di Vercel** (Add New → Project → pilih repository). Di **Environment Variables**, isi `DATABASE_URL`, `DATABASE_POOL_MAX=1`, `AUTH_SECRET`, `APP_URL`, `ADMIN_PATH`, `ADMIN_LOGIN_PATH`, `STORAGE_DRIVER=s3`, semua `S3_*`, dan variabel Upstash. Lalu **Deploy**.

6. **Pilih region fungsi yang dekat dengan database:** Project → Settings → Functions → Region → Singapore (`sin1`).

7. **Tambahkan domain** di Project → Settings → Domains.

### Batasan Vercel

- Ukuran upload maksimal sekitar **4 MB** per file.
- Paket **Hobby hanya untuk non-komersial**. Situs dengan iklan atau jualan butuh paket Pro.
- Setiap kali skema database berubah di versi baru, jalankan `npm run db:migrate` dari komputermu dengan `DATABASE_URL` produksi sebelum atau sesudah deploy.

---

## Setelah situs online

- [ ] Login lewat alamat login rahasia, lalu ganti password admin di **Profil**.
- [ ] **Pengaturan → Umum:** cek nama situs dan URL situs.
- [ ] **Situs:** pastikan domain produksi terdaftar (seed mendaftarkan host dari `APP_URL` otomatis).
- [ ] Hapus `SEED_ADMIN_PASSWORD` dari environment kalau tidak dipakai lagi.
- [ ] Daftarkan `https://domain-anda/sitemap.xml` di Google Search Console.
- [ ] Pasang monitor uptime ke `https://domain-anda/api/health`.
- [ ] Coba backup **dan** restore sekali, supaya yakin keduanya jalan.

## Mengatasi masalah

| Gejala | Penyebab & solusi |
| --- | --- |
| Server tidak mau start, log berisi `[cms] Konfigurasi produksi belum benar` | Baca daftar di bawah pesan itu, perbaiki variabelnya, lalu restart. |
| Halaman admin/login 404 | Itu disengaja kalau `ADMIN_PATH` / `ADMIN_LOGIN_PATH` diisi. Buka alamat kustomnya. Lupa alamatnya? Lihat environment variable di server. |
| Upload gambar gagal (error 500) | Paket di-build di OS yang berbeda dengan server. Build ulang di Linux (GitHub Actions/WSL). |
| `/api/health` berisi `"db":"down"` | `DATABASE_URL` salah, database mati, atau user tidak punya akses. |
| Gambar hilang setelah update di cPanel | `UPLOAD_DIR` masih di dalam folder aplikasi. Pindahkan ke folder di luar folder aplikasi. |
| Lupa password admin dan email belum disetel | Di Terminal (folder aplikasi): `node db/reset-password.cjs`, lalu ketik email/username dan password baru dua kali. |
| Dev lokal: `PGlite failed to initialize properly` | Folder `.pglite` rusak karena proses dev dimatikan paksa saat sedang menulis (termasuk saat Next.js me-restart dirinya setelah `next.config.ts` diubah). Hentikan dev server dengan **Ctrl+C**, jangan ditutup paksa. Ini salah satu alasan PGlite tidak dipakai di produksi. |

## Memasang Google AdSense

1. Situs harus sudah online di domain sendiri, berisi konten asli yang cukup, dan punya halaman **Tentang**, **Kontak**, dan **Kebijakan Privasi** (sebutkan penggunaan cookie oleh Google).
2. Daftarkan situs di AdSense. Salin **ID penayang** (`ca-pub-…`) ke **Pengaturan → Iklan**, aktifkan iklan, lalu simpan.
3. Cek `https://domainanda.com/ads.txt`: isinya harus satu baris `google.com, pub-…, DIRECT, f08c47fec0942fa0`.
4. Di AdSense pilih situs → minta peninjauan. Selama menunggu, biarkan **Iklan otomatis** aktif.
5. Setelah disetujui, buat unit iklan (Display responsif dan In-article), lalu tempel angka `data-ad-slot` ke kolom unit iklan yang diinginkan.
6. Aktifkan pesan persetujuan GDPR di AdSense → **Privasi & pesan** jika ada pengunjung dari Eropa/Inggris.
7. Jangan klik iklan sendiri. Opsi "Sembunyikan iklan untuk pengguna yang login" sebaiknya tetap aktif.

## Backup isi website dari admin

Selain `deploy/backup.sh` (dump seluruh database), setiap situs bisa dicadangkan dari **Sistem → Backup & Restore**. Hasilnya satu file ZIP berisi konten dan media yang bisa dipulihkan ke server mana pun, misalnya untuk pindah dari cPanel ke VPS. Simpan file itu di tempat aman, karena berisi email penulis dan komentator. Salinan otomatis sebelum restore disimpan di `BACKUP_DIR` (default `./storage/backups`). Pastikan folder ini ikut di-backup dan tidak bisa diakses publik.

**Backup otomatis** berjalan setiap hari jam 02.00 setelah cron dipasang (**Pengaturan → Tugas terjadwal**). Atur jadwal, jumlah yang disimpan, dan salinan email di halaman Backup & Restore.

Di cPanel, setel `BACKUP_DIR` ke folder **di luar** folder aplikasi, misalnya `BACKUP_DIR=/home/USER/cms-backups`, lalu restart aplikasi. Kalau tidak, backup tersimpan di `~/cms/storage/backups` dan ikut terhapus saat isi `~/cms` diganti waktu update. Backup di server yang sama tidak menolong kalau akun hosting hilang, jadi isi juga email salinan atau unduh backup secara berkala.

## Mengaktifkan email (reset kata sandi & notifikasi)

1. Siapkan akun email pengirim, misalnya `noreply@domain-anda.com` dari hosting (DomaiNesia menyediakan email di cPanel), atau layanan seperti Brevo, Mailgun, dan Amazon SES.
2. Isi **Pengaturan → Email (SMTP)**:
   - Host, misalnya `mail.domain-anda.com`.
   - Port `465` dengan SSL/TLS aktif, atau `587` dengan SSL/TLS mati (STARTTLS).
   - Username, kata sandi, dan email pengirim.
3. Klik **Simpan perubahan**, lalu **Kirim email uji**. Email uji dikirim ke alamat akun Anda.
4. Supaya email tidak masuk spam, tambahkan record **SPF** dan **DKIM** di DNS domain sesuai petunjuk penyedia email.

Setelah email aktif, halaman login punya link **Lupa kata sandi?**. Kalau email belum aktif dan admin lupa kata sandi, jalankan `node db/seed.cjs` di server dengan `SEED_ADMIN_EMAIL` baru (email yang belum terdaftar) dan `SEED_ADMIN_PASSWORD` yang kuat. Perintah ini membuat super admin baru. Masuk dengan akun itu, lalu ganti kata sandi akun lama di **Pengguna → Edit**.

## Pindah dari Blogger

1. Di Blogger: **Setelan → Kelola blog → Cadangkan konten → Unduh**. Hasilnya file `.xml`.
2. Di CMS: **Sistem → Backup & Restore → Import dari Blogger**. Unggah file itu, periksa ringkasannya, pilih opsi, lalu klik **Mulai import**.
3. Biarkan blog Blogger tetap online selama import, karena gambar diunduh langsung dari server Google.
4. Kalau domain kustom yang dulu dipakai Blogger dipindah ke server ini, redirect 301 otomatis membuat URL lama (`/2024/05/judul.html`) tetap berfungsi. Jadi peringkat Google dan link dari situs lain tidak hilang. Setelah itu, kirim ulang `sitemap.xml` di Search Console.
5. Kalau blog lama memakai alamat `*.blogspot.com`, redirect dari sana tidak bisa dibuat, karena alamat itu dikendalikan Google.

