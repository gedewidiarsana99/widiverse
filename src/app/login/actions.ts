"use server";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { adminUrl, loginPath } from "@/lib/admin-path";
import { headers } from "next/headers";
import { after } from "next/server";
import bcrypt from "bcryptjs";
import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { getPublicSite } from "@/lib/tenant";
import { mailConfigured } from "@/lib/mail";
import { logActivity } from "@/lib/activity";
import { sendResetEmail, verifyResetToken } from "@/modules/users/password-reset";

export type LoginState = { error?: string; redirectTo?: string; needCode?: boolean } | undefined;

/**
 * Signs in without a server-side redirect: the form then does a full page load
 * of `redirectTo`. A server-action redirect is rendered internally and skips
 * src/proxy.ts, so a custom ADMIN_PATH would answer 404 on the first load.
 *
 * Accounts with two-factor authentication answer `needCode` after a correct
 * password; the form then asks for the code and submits all three fields again.
 */
export async function loginAction(_: LoginState, formData: FormData): Promise<LoginState> {
  const cb = String(formData.get("callbackUrl") || "");
  const redirectTo = cb.startsWith("/") && !cb.startsWith("//") ? cb : adminUrl("/admin");
  try {
    await signIn("credentials", { email: formData.get("email"), password: formData.get("password"), code: formData.get("code") ?? "", redirect: false });
    return { redirectTo };
  } catch (e) {
    if (e instanceof AuthError) {
      const code = (e as AuthError & { code?: string }).code;
      if (code === "totp_required") return { needCode: true };
      if (code === "totp_invalid") return { needCode: true, error: "Kode verifikasi salah atau sudah dipakai." };
      if (code === "locked") return { error: "Akun dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam 15 menit, atau atur ulang kata sandi." };
      if (code === "rate_limited") return { error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." };
      return { error: "Email/username atau kata sandi salah." };
    }
    throw e;
  }
}

/* ---------------- password reset ---------------- */

const clientIp = async () => (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

export type ForgotState = { done?: boolean; error?: string } | undefined;

/**
 * Always answers the same way whether or not the account exists, and sends the
 * email after the response (next/server `after`), so neither the message nor
 * the response time tells a visitor which emails are registered.
 */
export async function requestResetAction(_: ForgotState, formData: FormData): Promise<ForgotState> {
  const login = String(formData.get("email") || "").toLowerCase().trim().slice(0, 200);
  if (!login) return { error: "Isi email atau username Anda." };
  const ip = await clientIp();
  if (!(await rateLimit(`pwreset-ip:${ip}`, 5, 15 * 60_000)).ok) return { error: "Terlalu banyak permintaan. Coba lagi dalam 15 menit." };
  const site = await getPublicSite();
  if (!site) return { error: "Website tidak ditemukan." };
  if (process.env.NODE_ENV === "production" && !(await mailConfigured(site.id))) {
    return { error: "Pengiriman email belum disetel di website ini. Hubungi administrator untuk mengatur ulang kata sandi." };
  }
  after(async () => {
    if (!(await rateLimit(`pwreset:${login}`, 3, 60 * 60_000)).ok) return;
    const [user] = await db.select().from(users).where(and(or(eq(users.email, login), eq(users.username, login)), isNull(users.deletedAt))).limit(1);
    if (!user) return;
    const r = await sendResetEmail(site.id, user);
    await logActivity({ siteId: site.id, userId: user.id, action: "user.password_reset_requested", entityType: "user", entityId: user.id, summary: r.ok ? "Meminta link reset kata sandi" : `Gagal mengirim link reset kata sandi: ${r.error}`, meta: { ip } });
  });
  return { done: true };
}

export type ResetState = { done?: boolean; error?: string; loginUrl?: string } | undefined;

const newPassword = z.string().min(8, "Kata sandi minimal 8 karakter.").max(128).regex(/[A-Za-z]/, "Kata sandi harus mengandung huruf.").regex(/[0-9]/, "Kata sandi harus mengandung angka.");

export async function resetPasswordAction(_: ResetState, formData: FormData): Promise<ResetState> {
  const ip = await clientIp();
  if (!(await rateLimit(`pwreset-set:${ip}`, 10, 15 * 60_000)).ok) return { error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." };
  const password = String(formData.get("password") || "");
  if (password !== String(formData.get("confirm") || "")) return { error: "Konfirmasi kata sandi tidak sama." };
  const parsed = newPassword.safeParse(password);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const user = await verifyResetToken(String(formData.get("token") || ""));
  if (!user) return { error: "Link sudah kedaluwarsa atau sudah dipakai. Minta link baru." };
  await db.update(users).set({ passwordHash: await bcrypt.hash(parsed.data, 12), failedLogins: 0, lockedUntil: null }).where(eq(users.id, user.id));
  const [{ revokeAllSessions }, { notifySecurity }] = await Promise.all([import("@/lib/sessions"), import("@/modules/notifications/service")]);
  const signedOut = await revokeAllSessions(user.id);
  const site = await getPublicSite();
  if (site) await logActivity({ siteId: site.id, userId: user.id, action: "user.password_reset", entityType: "user", entityId: user.id, summary: `Mengatur ulang kata sandi lewat link email (${signedOut} sesi dikeluarkan)`, meta: { ip } });
  after(() => notifySecurity(user.id, "security.password_changed", "Kata sandi diatur ulang", `Kata sandi akun Anda diatur ulang lewat link email (IP ${ip}) dan semua sesi dikeluarkan. Kalau ini bukan Anda, segera hubungi administrator.`));
  return { done: true, loginUrl: loginPath() };
}
