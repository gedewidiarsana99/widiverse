"use server";
/**
 * Profile → Keamanan: two-factor authentication (TOTP + backup codes), active
 * sessions, and email notification preferences. Plus the admin escape hatch
 * for a member who lost their authenticator.
 */
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/db";
import { roles, siteMembers, users } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { revokeAllSessions, revokeSession } from "@/lib/sessions";
import { decryptSecret, encryptSecret, generateBackupCodes, generateTotpSecret, matchBackupCode, otpauthUri, verifyTotp } from "@/lib/totp";
import { notifySecurity } from "@/modules/notifications/service";
import { NOTIFY_CATEGORIES } from "@/modules/notifications/types";
import type { ActionResult } from "@/lib/utils";

const fail = (e: unknown): ActionResult<never> => {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan" };
};

async function me() {
  const ctx = await assertPermission("dashboard.view");
  const [u] = await db.select().from(users).where(eq(users.id, ctx.user.id));
  return { ctx, u };
}

/* ---------------- two-factor authentication ---------------- */

/** Step 1: creates a fresh secret (not active yet) and returns it for the authenticator app. */
export async function startTotpSetupAction(): Promise<ActionResult<{ secret: string; uri: string }>> {
  try {
    const { ctx, u } = await me();
    if (u.totpEnabledAt) return { ok: false, error: "Verifikasi dua langkah sudah aktif." };
    const secret = generateTotpSecret();
    await db.update(users).set({ totpSecret: encryptSecret(secret) }).where(eq(users.id, u.id));
    const s = await getSettings(ctx.site.id);
    return { ok: true, data: { secret, uri: otpauthUri(secret, u.email, s.general.siteName) } };
  } catch (e) {
    return fail(e);
  }
}

/** Step 2: the first valid code turns 2FA on and returns the backup codes (shown once). */
export async function confirmTotpAction(code: string): Promise<ActionResult<{ backupCodes: string[] }>> {
  try {
    const { ctx, u } = await me();
    if (!(await rateLimit(`totp-setup:${u.id}`, 10, 15 * 60_000)).ok) return { ok: false, error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." };
    if (u.totpEnabledAt) return { ok: false, error: "Verifikasi dua langkah sudah aktif." };
    const secret = decryptSecret(u.totpSecret);
    if (!secret) return { ok: false, error: "Mulai ulang pengaturan verifikasi dua langkah." };
    const step = verifyTotp(secret, code);
    if (step == null) return { ok: false, error: "Kode salah. Pastikan jam di ponsel sudah tepat, lalu coba kode terbaru." };
    const { plain, hashes } = generateBackupCodes();
    await db.update(users).set({ totpEnabledAt: new Date(), totpLastStep: step, backupCodes: hashes }).where(eq(users.id, u.id));
    await logActivity({ siteId: ctx.site.id, userId: u.id, action: "user.2fa_enabled", entityType: "user", entityId: u.id, summary: "Mengaktifkan verifikasi dua langkah" });
    await notifySecurity(u.id, "security.2fa_enabled", "Verifikasi dua langkah diaktifkan", "Mulai sekarang login ke akun Anda memerlukan kode dari aplikasi authenticator.");
    revalidatePath("/admin/profile/security");
    return { ok: true, data: { backupCodes: plain }, message: "Verifikasi dua langkah aktif" };
  } catch (e) {
    return fail(e);
  }
}

async function checkPasswordAndCode(u: typeof users.$inferSelect, password: string, code: string): Promise<string | null> {
  if (!(await rateLimit(`totp-manage:${u.id}`, 10, 15 * 60_000)).ok) return "Terlalu banyak percobaan. Coba lagi dalam 15 menit.";
  if (!(await bcrypt.compare(password, u.passwordHash))) return "Kata sandi salah.";
  const secret = decryptSecret(u.totpSecret);
  if (secret && verifyTotp(secret, code) != null) return null;
  if (matchBackupCode(u.backupCodes, code) >= 0) return null;
  return "Kode verifikasi salah.";
}

export async function disableTotpAction(input: { password: string; code: string }): Promise<ActionResult> {
  try {
    const { ctx, u } = await me();
    if (!u.totpEnabledAt) return { ok: false, error: "Verifikasi dua langkah belum aktif." };
    const bad = await checkPasswordAndCode(u, input.password ?? "", input.code ?? "");
    if (bad) return { ok: false, error: bad };
    await db.update(users).set({ totpEnabledAt: null, totpSecret: null, totpLastStep: null, backupCodes: [] }).where(eq(users.id, u.id));
    await logActivity({ siteId: ctx.site.id, userId: u.id, action: "user.2fa_disabled", entityType: "user", entityId: u.id, summary: "Mematikan verifikasi dua langkah" });
    await notifySecurity(u.id, "security.2fa_disabled", "Verifikasi dua langkah dimatikan", "Login ke akun Anda sekarang hanya memakai kata sandi. Kalau ini bukan Anda, segera ganti kata sandi.");
    revalidatePath("/admin/profile/security");
    return { ok: true, message: "Verifikasi dua langkah dimatikan" };
  } catch (e) {
    return fail(e);
  }
}

export async function regenerateBackupCodesAction(input: { password: string; code: string }): Promise<ActionResult<{ backupCodes: string[] }>> {
  try {
    const { ctx, u } = await me();
    if (!u.totpEnabledAt) return { ok: false, error: "Verifikasi dua langkah belum aktif." };
    const bad = await checkPasswordAndCode(u, input.password ?? "", input.code ?? "");
    if (bad) return { ok: false, error: bad };
    const { plain, hashes } = generateBackupCodes();
    await db.update(users).set({ backupCodes: hashes }).where(eq(users.id, u.id));
    await logActivity({ siteId: ctx.site.id, userId: u.id, action: "user.2fa_backup_regenerated", entityType: "user", entityId: u.id, summary: "Membuat kode cadangan 2FA baru" });
    revalidatePath("/admin/profile/security");
    return { ok: true, data: { backupCodes: plain }, message: "Kode cadangan baru dibuat. Kode lama tidak berlaku lagi." };
  } catch (e) {
    return fail(e);
  }
}

/** Admin: turn off 2FA for a member who lost their phone (same rules as editing that member). */
export async function adminDisableTotpAction(userId: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("users.manage");
    if (userId === ctx.user.id) return { ok: false, error: "Atur verifikasi dua langkah Anda sendiri di Profil → Keamanan." };
    const [m] = await db.select({ level: roles.level }).from(siteMembers).innerJoin(roles, eq(roles.id, siteMembers.roleId)).where(and(eq(siteMembers.userId, userId), eq(siteMembers.siteId, ctx.site.id)));
    if (!m) return { ok: false, error: "Pengguna bukan anggota website ini" };
    if (m.level > ctx.role.level) return { ok: false, error: "Tidak diizinkan" };
    const [u] = await db.select({ name: users.name, isSuperAdmin: users.isSuperAdmin }).from(users).where(eq(users.id, userId));
    if (!u) return { ok: false, error: "Pengguna tidak ditemukan" };
    if (u.isSuperAdmin && !ctx.user.isSuperAdmin) return { ok: false, error: "Tidak diizinkan" };
    await db.update(users).set({ totpEnabledAt: null, totpSecret: null, totpLastStep: null, backupCodes: [] }).where(eq(users.id, userId));
    await revokeAllSessions(userId);
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "user.2fa_reset", entityType: "user", entityId: userId, summary: `Mematikan verifikasi dua langkah milik ${u.name}` });
    await notifySecurity(userId, "security.2fa_reset", "Verifikasi dua langkah dimatikan oleh admin", `${ctx.user.name} mematikan verifikasi dua langkah akun Anda dan mengeluarkan semua sesi. Login lagi, lalu aktifkan kembali di Profil → Keamanan.`);
    revalidatePath("/admin/users");
    return { ok: true, message: `Verifikasi dua langkah ${u.name} dimatikan` };
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- sessions ---------------- */

export async function revokeSessionAction(sid: string): Promise<ActionResult> {
  try {
    const { ctx } = await me();
    const session = await auth();
    if (sid === session?.sid) return { ok: false, error: "Ini sesi yang sedang Anda pakai. Gunakan tombol Keluar." };
    const n = await revokeSession(ctx.user.id, z.uuid().parse(sid));
    if (!n) return { ok: false, error: "Sesi tidak ditemukan" };
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "user.session_revoked", entityType: "user", entityId: ctx.user.id, summary: "Mengeluarkan satu sesi login" });
    revalidatePath("/admin/profile/security");
    return { ok: true, message: "Perangkat dikeluarkan" };
  } catch (e) {
    return fail(e);
  }
}

export async function revokeOtherSessionsAction(): Promise<ActionResult> {
  try {
    const { ctx } = await me();
    const session = await auth();
    const n = await revokeAllSessions(ctx.user.id, session?.sid);
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "user.sessions_revoked", entityType: "user", entityId: ctx.user.id, summary: `Mengeluarkan ${n} sesi lain` });
    revalidatePath("/admin/profile/security");
    return { ok: true, message: n ? `${n} perangkat lain dikeluarkan` : "Tidak ada sesi lain" };
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- notification preferences ---------------- */

export async function saveNotifyPrefsAction(prefs: Record<string, boolean>): Promise<ActionResult> {
  try {
    const { ctx } = await me();
    const clean = Object.fromEntries(Object.keys(NOTIFY_CATEGORIES).map((k) => [k, !!prefs?.[k]]));
    await db.update(users).set({ notifyPrefs: clean }).where(eq(users.id, ctx.user.id));
    revalidatePath("/admin/profile/security");
    return { ok: true, message: "Preferensi notifikasi disimpan" };
  } catch (e) {
    return fail(e);
  }
}
