/**
 * Password reset links without a database table.
 *
 * Token = "<userId>.<expiresAt>.<signature>", where the signature is an
 * HMAC-SHA256 (keyed with AUTH_SECRET) over the user id, the expiry and the
 * user's current password hash. So a link:
 *  - expires after RESET_TTL_MINUTES,
 *  - works only once (setting a password changes the hash, which voids it),
 *  - is also voided by any other password change,
 *  - cannot be forged without AUTH_SECRET.
 */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { loginPath } from "@/lib/admin-path";
import { emailTemplate, sendMail, type MailResult } from "@/lib/mail";
import { getSettings } from "@/lib/settings";
import { getPublicBaseUrl } from "@/lib/site-url";

export const RESET_TTL_MINUTES = 60;

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET belum disetel");
  return s;
};
const sign = (id: string, exp: number, hash: string) => createHmac("sha256", secret()).update(`pwreset:${id}:${exp}:${hash}`).digest("base64url");

export function createResetToken(user: { id: string; passwordHash: string }, now = Date.now()) {
  const exp = Math.floor(now / 1000) + RESET_TTL_MINUTES * 60;
  return `${user.id}.${exp}.${sign(user.id, exp, user.passwordHash)}`;
}

/** Returns the user for a valid, unexpired, unused token; otherwise null. */
export async function verifyResetToken(token: string) {
  const m = /^([0-9a-f-]{36})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token ?? "");
  if (!m) return null;
  const [, id, expRaw, sig] = m;
  const exp = Number(expRaw);
  if (exp * 1000 < Date.now()) return null;
  const [user] = await db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  if (!user) return null;
  const expected = Buffer.from(sign(user.id, exp, user.passwordHash));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return user;
}

/** Emails a reset link. The link uses the site's configured address, never the request's Host header. */
export async function sendResetEmail(siteId: string, user: { id: string; name: string; email: string; passwordHash: string }, opts: { byAdmin?: string } = {}): Promise<MailResult> {
  const [settings, base] = await Promise.all([getSettings(siteId), getPublicBaseUrl(siteId)]);
  const url = `${base}${loginPath()}/reset?token=${encodeURIComponent(createResetToken(user))}`;
  const { html, text } = emailTemplate({
    siteName: settings.general.siteName,
    heading: "Atur ulang kata sandi",
    paragraphs: [
      `Halo ${user.name},`,
      opts.byAdmin
        ? `${opts.byAdmin} mengirimkan link untuk mengatur kata sandi akun Anda di ${settings.general.siteName}.`
        : `Ada permintaan untuk mengatur ulang kata sandi akun Anda di ${settings.general.siteName}.`,
      `Link ini berlaku ${RESET_TTL_MINUTES} menit dan hanya bisa dipakai sekali.`,
    ],
    button: { label: "Buat kata sandi baru", url },
    footer: "Jika Anda tidak meminta ini, abaikan email ini. Kata sandi Anda tidak berubah.",
  });
  return sendMail(siteId, { to: user.email, subject: `Atur ulang kata sandi – ${settings.general.siteName}`, text, html });
}
