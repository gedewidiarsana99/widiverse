/**
 * Production configuration check, run once at server start (src/instrumentation.ts).
 * Fatal problems stop the server with a clear message instead of failing later
 * in odd ways; softer problems are logged as warnings.
 */
import { adminSlug, loginSlug } from "@/lib/admin-path";
import { rateLimitBackend } from "@/lib/rate-limit";

export type EnvReport = { errors: string[]; warnings: string[] };

export function checkEnv(env: NodeJS.ProcessEnv = process.env): EnvReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const serverless = !!env.VERCEL;
  const db = env.DATABASE_URL ?? "";
  const secret = env.AUTH_SECRET ?? "";

  if (!db) errors.push("DATABASE_URL belum diisi.");
  else if (db.startsWith("pglite:")) {
    if (serverless) errors.push("DATABASE_URL memakai PGlite, yang tidak bisa dipakai di Vercel. Pakai PostgreSQL online (Neon, Supabase, dll).");
    else warnings.push("DATABASE_URL memakai PGlite (database lokal untuk development). Untuk produksi pakai PostgreSQL.");
  }

  if (!secret || secret === "change-me") errors.push("AUTH_SECRET belum diganti. Buat dengan: npx auth secret  (atau openssl rand -base64 32)");
  else if (secret.length < 32) errors.push("AUTH_SECRET terlalu pendek (minimal 32 karakter).");

  if ((env.STORAGE_DRIVER ?? "local") === "s3") {
    for (const k of ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) if (!env[k]) errors.push(`STORAGE_DRIVER=s3 tetapi ${k} belum diisi.`);
    if (!env.S3_ENDPOINT && !env.S3_PUBLIC_URL) warnings.push("S3_ENDPOINT / S3_PUBLIC_URL kosong: URL gambar mungkin salah.");
  } else if (serverless) {
    errors.push("STORAGE_DRIVER=local tidak bisa dipakai di Vercel (disk tidak permanen). Pakai STORAGE_DRIVER=s3 (Cloudflare R2, S3, dll).");
  }

  if (!env.APP_URL || /localhost|127\.0\.0\.1/.test(env.APP_URL)) warnings.push("APP_URL belum diisi dengan alamat domain produksi.");
  if (!adminSlug() || !loginSlug()) warnings.push("ADMIN_PATH / ADMIN_LOGIN_PATH belum diisi: dasbor masih di /admin dan login di /login.");
  if (serverless && rateLimitBackend() === "memory") warnings.push("Batas percobaan login memakai memori. Di Vercel isi UPSTASH_REDIS_REST_URL dan UPSTASH_REDIS_REST_TOKEN agar efektif.");

  return { errors, warnings };
}

export function assertProductionEnv() {
  const { errors, warnings } = checkEnv();
  for (const w of warnings) console.warn(`[cms] PERINGATAN: ${w}`);
  if (errors.length) {
    const msg = ["[cms] Konfigurasi produksi belum benar:", ...errors.map((e) => `  - ${e}`), "Perbaiki environment variable di atas lalu jalankan ulang."].join("\n");
    console.error(msg);
    throw new Error(msg);
  }
}
