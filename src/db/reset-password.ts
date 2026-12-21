/**
 * Resets a user's password from the server terminal (for when nobody can sign in
 * and email is not configured). The new password is typed interactively and
 * never echoed. Run: `npm run db:reset-password` (dev) or
 * `node db/reset-password.cjs` (standalone package).
 */
import "./load-env";
import readline from "node:readline";
import bcrypt from "bcryptjs";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "./index";
import { users, userSessions } from "./schema";

// One readline for every question: separate interfaces would swallow piped input.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
let masked = false;
const writer = rl as unknown as { _writeToOutput: (s: string) => void };
const write = writer._writeToOutput.bind(rl);
writer._writeToOutput = (s) => write(masked && !/[\r\n]/.test(s) ? "*".repeat(s.length) : s);
const lines: string[] = [];
const waiting: ((l: string) => void)[] = [];
rl.on("line", (l) => { const w = waiting.shift(); if (w) w(l); else lines.push(l); });

function ask(q: string, hidden = false): Promise<string> {
  process.stdout.write(q);
  masked = hidden;
  return new Promise((resolve) => {
    const done = (l: string) => { masked = false; if (hidden && process.stdin.isTTY) process.stdout.write("\n"); resolve(l); };
    const l = lines.shift();
    if (l !== undefined) done(l); else waiting.push(done);
  });
}

async function main() {
  const login = (await ask("Email atau username akun: ")).trim().toLowerCase();
  const p1 = await ask("Password baru: ", true);
  const p2 = await ask("Ulangi password baru: ", true);
  if (p1 !== p2) throw new Error("Kedua password tidak sama. Tidak ada yang diubah.");
  if (p1.length < 8 || !/[A-Za-z]/.test(p1) || !/[0-9]/.test(p1)) throw new Error("Password minimal 8 karakter dan harus berisi huruf serta angka.");
  const where = and(or(eq(sql`lower(${users.email})`, login), eq(sql`lower(${users.username})`, login)), isNull(users.deletedAt));
  const [found] = await db.select({ id: users.id, totp: users.totpEnabledAt }).from(users).where(where).limit(1);
  if (!found) throw new Error("Akun tidak ditemukan. Periksa email/username.");
  const no2fa = !!found.totp && /^(y|ya|yes)$/i.test((await ask("Akun ini memakai verifikasi dua langkah. Matikan juga? (y/N): ")).trim());
  await db
    .update(users)
    .set({ passwordHash: await bcrypt.hash(p1, 12), failedLogins: 0, lockedUntil: null, ...(no2fa ? { totpEnabledAt: null, totpSecret: null, totpLastStep: null, backupCodes: [] } : {}) })
    .where(eq(users.id, found.id));
  // End every open session of this account.
  await db.update(userSessions).set({ revokedAt: new Date() }).where(and(eq(userSessions.userId, found.id), isNull(userSessions.revokedAt)));
  console.log(`✔ Password diganti${no2fa ? ", verifikasi dua langkah dimatikan" : ""}, dan semua sesi dikeluarkan. Silakan login dengan password baru.`);
}

main().then(() => { rl.close(); process.exit(0); }).catch((e) => { console.error("✖", e instanceof Error ? e.message : e); process.exit(1); });
