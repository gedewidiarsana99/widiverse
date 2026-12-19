/**
 * Packs the production build into a self-contained folder + archive for hosts
 * without Docker (cPanel "Setup Node.js App", Nimbus, Plesk, plain VPS + PM2).
 *
 *   npm run build:standalone      # next build + this script
 *
 * Output: dist/cms-standalone/ and dist/cms-standalone.tar.gz containing
 *   server.js               start with: node server.js
 *   .next/, node_modules/   traced runtime files (no npm install needed)
 *   public/, drizzle/       static files and SQL migrations
 *   db/migrate.cjs, db/seed.cjs   database setup: node db/migrate.cjs && node db/seed.cjs
 *   db/reset-password.cjs         reset a password from the terminal: node db/reset-password.cjs
 *
 * Native modules (sharp) are copied for the OS that ran the build, so build on
 * Linux x64 for a Linux server (WSL, a Linux PC, or the GitHub Actions workflow).
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { build } from "esbuild";

const root = process.cwd();
const standalone = join(root, ".next", "standalone");
const dist = join(root, "dist");
const out = join(dist, "cms-standalone");

if (!existsSync(join(standalone, "server.js"))) {
  console.error("✖ .next/standalone/server.js tidak ada. Jalankan `npm run build` dulu (next.config: output \"standalone\").");
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Next copies local data dirs it sees into standalone; never ship them.
const skip = new Set([".env", ".env.local", ".pglite", "storage", "dist", "backups"]);
cpSync(standalone, out, { recursive: true, dereference: true, filter: (src) => !skip.has(src.slice(standalone.length + 1).split(/[\\/]/)[0]) || src === standalone });
cpSync(join(root, ".next", "static"), join(out, ".next", "static"), { recursive: true });
if (existsSync(join(root, "public"))) cpSync(join(root, "public"), join(out, "public"), { recursive: true });
cpSync(join(root, "drizzle"), join(out, "drizzle"), { recursive: true });
copyFileSync(join(root, ".env.example"), join(out, ".env.example"));

// Plain-JS database scripts (no tsx / dev dependencies needed on the server).
await build({
  entryPoints: { migrate: "src/db/migrate.ts", seed: "src/db/seed.ts", "reset-password": "src/db/reset-password.ts" },
  outdir: join(out, "db"),
  outExtension: { ".js": ".cjs" },
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  tsconfig: "tsconfig.json",
  external: ["pg", "pg-native", "@electric-sql/pglite", "sharp"],
  logLevel: "warning",
});

writeFileSync(
  join(out, "DEPLOY.txt"),
  [
    "Modern CMS — paket standalone",
    "",
    "1. Isi environment variable (lihat .env.example) di panel hosting, atau salin .env.example menjadi .env lalu edit.",
    "   Wajib: DATABASE_URL, AUTH_SECRET, APP_URL. Disarankan: ADMIN_PATH, ADMIN_LOGIN_PATH, UPLOAD_DIR (folder di luar folder aplikasi).",
    "2. Siapkan database (sekali, dan setiap update):  node db/migrate.cjs && node db/seed.cjs",
    "3. Jalankan:  node server.js     (cPanel: Application startup file = server.js)",
    "",
    "Panduan lengkap: docs/DEPLOY.md di source code.",
    "",
  ].join("\n"),
);

execFileSync("tar", ["-czf", "cms-standalone.tar.gz", "cms-standalone"], { cwd: dist, stdio: "inherit" });

console.log(`✔ paket siap: dist/cms-standalone/ dan dist/cms-standalone.tar.gz`);
if (process.platform !== "linux" || process.arch !== "x64") {
  console.warn(`⚠ Paket ini dibuat di ${process.platform}-${process.arch}. Modul gambar (sharp) hanya cocok untuk sistem yang sama.`);
  console.warn("  Untuk server Linux, build di Linux (WSL / GitHub Actions: .github/workflows/build.yml).");
}
