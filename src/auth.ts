/**
 * Auth.js (NextAuth v5) configuration: credentials login, JWT sessions,
 * bcrypt password hashes, login rate limiting, account lockout, optional
 * two-factor authentication (TOTP or backup code) and server-side session
 * records that can be revoked (src/lib/sessions.ts).
 */
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { loginPath } from "@/lib/admin-path";
import { checkSession, createSession, knownDevice, deviceLabel, SESSION_MAX_AGE } from "@/lib/sessions";
import { decryptSecret, matchBackupCode, verifyTotp } from "@/lib/totp";

declare module "next-auth" {
  interface Session {
    user: { id: string; name: string; email: string; image?: string | null };
    sid?: string;
  }
  interface User {
    sid?: string;
  }
}

class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}
class Locked extends CredentialsSignin {
  code = "locked";
}
class TotpRequired extends CredentialsSignin {
  code = "totp_required";
}
class TotpInvalid extends CredentialsSignin {
  code = "totp_invalid";
}

/** Consecutive failures (any IP) before the account is locked, and for how long. */
export const LOCK_AFTER = 10;
export const LOCK_MINUTES = 15;

const loginSchema = z.object({
  email: z.string().min(1).max(200),
  password: z.string().min(1).max(200),
  code: z.string().max(40).optional().default(""),
});

async function recordFailure(user: typeof users.$inferSelect, ip: string) {
  const failed = user.failedLogins + 1;
  if (failed >= LOCK_AFTER) {
    const until = new Date(Date.now() + LOCK_MINUTES * 60_000);
    await db.update(users).set({ failedLogins: 0, lockedUntil: until }).where(eq(users.id, user.id));
    const [{ logActivity }, { notifySecurity }] = await Promise.all([import("@/lib/activity"), import("@/modules/notifications/service")]);
    await logActivity({ siteId: null, userId: user.id, action: "user.locked", entityType: "user", entityId: user.id, summary: `Akun dikunci ${LOCK_MINUTES} menit setelah ${LOCK_AFTER} percobaan login gagal`, meta: { ip } });
    await notifySecurity(user.id, "security.locked", "Akun Anda dikunci sementara", `Ada ${LOCK_AFTER} percobaan login gagal berturut-turut (terakhir dari IP ${ip}). Akun dikunci ${LOCK_MINUTES} menit. Kalau itu bukan Anda, segera ganti kata sandi dan aktifkan verifikasi dua langkah.`);
  } else {
    await db.update(users).set({ failedLogins: failed }).where(eq(users.id, user.id));
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
  pages: { signIn: loginPath() },
  trustHost: true,
  providers: [
    Credentials({
      credentials: { email: { label: "Email" }, password: { label: "Password", type: "password" }, code: { label: "Kode" } },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const ip = request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
        const ua = request?.headers?.get("user-agent") ?? null;
        const login = parsed.data.email.toLowerCase().trim();
        if (!(await rateLimit(`login:${ip}:${login}`, 8, 15 * 60_000)).ok) throw new RateLimited();

        const [user] = await db
          .select()
          .from(users)
          .where(and(or(eq(users.email, login), eq(users.username, login)), isNull(users.deletedAt)))
          .limit(1);
        // Always run bcrypt to keep timing similar for unknown users.
        const hash = user?.passwordHash ?? "$2a$12$CwTycUXWue0Thq9StjUM0uJ8.7k5m1b1Yt3Jt1Y5y5y5y5y5y5y5y";
        const valid = await bcrypt.compare(parsed.data.password, hash);
        if (user?.lockedUntil && user.lockedUntil > new Date()) throw new Locked();
        if (!user) return null;
        if (!valid) {
          await recordFailure(user, ip);
          return null;
        }

        // Second step.
        let usedBackup = false;
        if (user.totpEnabledAt) {
          const code = parsed.data.code.trim();
          if (!code) throw new TotpRequired();
          if (!(await rateLimit(`totp:${user.id}`, 10, 15 * 60_000)).ok) throw new RateLimited();
          const secret = decryptSecret(user.totpSecret);
          const step = secret ? verifyTotp(secret, code, user.totpLastStep) : null;
          if (step != null) {
            await db.update(users).set({ totpLastStep: step }).where(eq(users.id, user.id));
          } else {
            const i = matchBackupCode(user.backupCodes, code);
            if (i < 0) {
              await recordFailure(user, ip);
              throw new TotpInvalid();
            }
            usedBackup = true;
            await db.update(users).set({ backupCodes: user.backupCodes.filter((_, j) => j !== i) }).where(eq(users.id, user.id));
          }
        }

        const isNew = !(await knownDevice(user.id, ua));
        const sid = await createSession(user.id, ip, ua);
        await db.update(users).set({ lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null }).where(eq(users.id, user.id));

        const [{ logActivity }, { notifySecurity }] = await Promise.all([import("@/lib/activity"), import("@/modules/notifications/service")]);
        await logActivity({ siteId: null, userId: user.id, action: "user.login", entityType: "user", entityId: user.id, summary: `Login dari ${deviceLabel(ua)}${user.totpEnabledAt ? (usedBackup ? " (kode cadangan)" : " (2FA)") : ""}`, meta: { ip, ua } });
        if (isNew) await notifySecurity(user.id, "security.new_device", "Login dari perangkat baru", `Akun Anda baru saja dipakai login dari ${deviceLabel(ua)} (IP ${ip}). Kalau itu bukan Anda, buka Profil → Keamanan, keluarkan sesi tersebut, lalu ganti kata sandi.`);
        if (usedBackup) await notifySecurity(user.id, "security.backup_code", "Kode cadangan 2FA dipakai", `Satu kode cadangan dipakai untuk login. Sisa ${user.backupCodes.length - 1} kode. Buat kode baru di Profil → Keamanan kalau hampir habis.`);
        return { id: user.id, name: user.name, email: user.email, image: user.avatarUrl, sid };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        token.uid = user.id;
        token.sid = user.sid;
        return token;
      }
      // Tokens from before session records existed, or revoked/expired sessions, end here.
      if (typeof token.uid !== "string" || typeof token.sid !== "string") return null;
      if (!(await checkSession(token.sid, token.uid))) return null;
      return token;
    },
    session({ session, token }) {
      if (token.uid) session.user.id = token.uid as string;
      if (token.sid) session.sid = token.sid as string;
      return session;
    },
  },
});
