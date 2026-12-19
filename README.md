# Modern CMS

CMS mirip WordPress/Blogger berbasis **Next.js 16 (App Router + Turbopack)**, TypeScript, Tailwind v4, Drizzle ORM + PostgreSQL, Auth.js, dan Tiptap. Mendukung banyak website (multi-tenant), sistem tema, RBAC 6 peran, SEO lengkap, media library dengan konversi WebP, menu & widget drag-and-drop, serta moderasi komentar.

Dokumentasi arsitektur dan modul: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Panduan menulis dan format teks (heading, kotak info, tabel, Markdown): [docs/PANDUAN-MENULIS.md](docs/PANDUAN-MENULIS.md).

## Kebutuhan

- Node.js 20.9+ (diuji dengan Node 22/24)
- PostgreSQL 15+ **atau** tanpa server sama sekali (PGlite embedded untuk development)

## Menjalankan secara lokal

```bash
npm install
cp .env.example .env.local      # lalu isi AUTH_SECRET (npx auth secret)
npm run db:setup                # migrasi + seed data demo
npm run dev                     # http://localhost:3000
```

Tanpa PostgreSQL? Set `DATABASE_URL=pglite:./.pglite` di `.env.local`. PGlite hanya untuk satu proses (jangan jalankan `dev` dan `start` bersamaan pada folder data yang sama).

Admin: `http://localhost:3000/admin` — akun dibuat dari `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` saat seed pertama. **Ganti password setelah login pertama.**

## Script

| Script | Fungsi |
| --- | --- |
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` / `npm start` | Build & jalankan produksi (output `standalone`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:generate` | Buat migrasi SQL baru dari `src/db/schema.ts` |
| `npm run db:migrate` | Terapkan migrasi di `drizzle/` |
| `npm run db:seed` | Seed RBAC, tema, situs default, admin, konten demo (idempoten untuk RBAC/tema) |
| `npm run db:setup` | `db:migrate` + `db:seed` |
| `npm run build:standalone` | Build + paket siap upload untuk cPanel/PM2 (`dist/cms-standalone.tar.gz`) |

## Deploy

Panduan lengkap ada di **[docs/DEPLOY.md](docs/DEPLOY.md)**:

- **VPS + Docker** (paling disarankan): `docker compose --profile caddy up -d --build`, dengan HTTPS otomatis, backup, dan restore.
- **Shared hosting cPanel** (misalnya DomaiNesia Nimbus): upload paket `cms-standalone.tar.gz` lalu jalankan `node server.js`.
- **Vercel**: PostgreSQL online + penyimpanan S3/R2 + Upstash Redis.

Saat start di mode produksi, server memeriksa konfigurasi. Kalau ada yang fatal, misalnya `AUTH_SECRET` masih bawaan, server berhenti dengan pesan yang jelas. Status server bisa dicek di `GET /api/health`.

## Struktur singkat

```
src/
  app/(site)/        situs publik (beranda, artikel, kategori, tag, penulis, arsip, pencarian, halaman)
  app/admin/         dashboard admin
  app/api/           auth, upload media, tracking view, preview tema
  db/                schema Drizzle, koneksi, migrasi, seed
  modules/           logika bisnis per domain (server actions + query)
  themes/            tema bawaan (Aurora, Headline, Paper) + kontrak tema
  components/        UI, admin, editor Tiptap, komponen situs
  lib/               RBAC, settings, tenant, storage, sanitasi, rate-limit, util
```
