"use server";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, eq, isNull, ne, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roles, siteMembers, users } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { sanitizePlain } from "@/lib/sanitize";
import type { ActionResult } from "@/lib/utils";

const password = z.string().min(8, "Minimal 8 karakter").max(128).regex(/[A-Za-z]/, "Harus mengandung huruf").regex(/[0-9]/, "Harus mengandung angka");

const userSchema = z.object({
  id: z.uuid().optional(),
  email: z.email("Email tidak valid").max(200),
  username: z.string().trim().regex(/^[a-z0-9_.-]{3,40}$/, "3–40 karakter: huruf kecil, angka, _ . -"),
  name: z.string().trim().min(1).max(100),
  roleKey: z.string(),
  password: z.union([z.literal(""), password]).optional().default(""),
  bio: z.string().max(1000).optional().default(""),
});
export type UserInput = z.input<typeof userSchema>;

function err(e: unknown): ActionResult<never> {
  if (e instanceof PermissionError) return { ok: false, error: e.message };
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Input tidak valid", fieldErrors: Object.fromEntries(e.issues.map((i) => [i.path.join("."), [i.message]])) };
  console.error(e);
  return { ok: false, error: "Terjadi kesalahan" };
}

export async function saveUserAction(input: UserInput): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await assertPermission("users.manage");
    const v = userSchema.parse(input);
    const [role] = await db.select().from(roles).where(eq(roles.key, v.roleKey));
    if (!role) return { ok: false, error: "Role tidak dikenal" };
    if (role.level > ctx.role.level) return { ok: false, error: "Anda tidak dapat memberikan role yang lebih tinggi dari role Anda." };
    const email = v.email.toLowerCase();
    const [dup] = await db.select({ id: users.id }).from(users).where(and(or(eq(users.email, email), eq(users.username, v.username)), v.id ? ne(users.id, v.id) : undefined));
    if (dup) return { ok: false, error: "Email atau username sudah digunakan" };

    let id = v.id;
    if (id) {
      const [m] = await db.select({ level: roles.level }).from(siteMembers).innerJoin(roles, eq(roles.id, siteMembers.roleId)).where(and(eq(siteMembers.userId, id), eq(siteMembers.siteId, ctx.site.id)));
      if (!m && !ctx.user.isSuperAdmin) return { ok: false, error: "Pengguna bukan anggota website ini" };
      if (m && m.level > ctx.role.level) return { ok: false, error: "Anda tidak dapat mengubah pengguna dengan role lebih tinggi." };
      if (id === ctx.user.id && role.level < ctx.role.level) return { ok: false, error: "Anda tidak dapat menurunkan role Anda sendiri." };
      await db.update(users).set({ email, username: v.username, name: sanitizePlain(v.name), bio: v.bio, isSuperAdmin: role.key === "super_admin", ...(v.password ? { passwordHash: await bcrypt.hash(v.password, 12), failedLogins: 0, lockedUntil: null } : {}) }).where(eq(users.id, id));
      if (v.password && id !== ctx.user.id) {
        const { revokeAllSessions } = await import("@/lib/sessions");
        await revokeAllSessions(id);
      }
    } else {
      if (!v.password) return { ok: false, error: "Kata sandi wajib untuk pengguna baru", fieldErrors: { password: ["Wajib diisi"] } };
      const [row] = await db.insert(users).values({ email, username: v.username, name: sanitizePlain(v.name), bio: v.bio, passwordHash: await bcrypt.hash(v.password, 12), isSuperAdmin: role.key === "super_admin" }).returning({ id: users.id });
      id = row.id;
    }
    await db.insert(siteMembers).values({ siteId: ctx.site.id, userId: id, roleId: role.id }).onConflictDoUpdate({ target: [siteMembers.siteId, siteMembers.userId], set: { roleId: role.id } });
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: v.id ? "user.updated" : "user.created", entityType: "user", entityId: id, summary: `${v.id ? "Memperbarui" : "Menambahkan"} pengguna ${v.name} (${role.name})` });
    revalidatePath("/admin/users");
    return { ok: true, data: { id }, message: "Pengguna disimpan" };
  } catch (e) {
    return err(e);
  }
}

export async function removeUserAction(userId: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("users.manage");
    if (userId === ctx.user.id) return { ok: false, error: "Anda tidak dapat menghapus akun Anda sendiri." };
    const [m] = await db.select({ level: roles.level }).from(siteMembers).innerJoin(roles, eq(roles.id, siteMembers.roleId)).where(and(eq(siteMembers.userId, userId), eq(siteMembers.siteId, ctx.site.id)));
    if (!m) return { ok: false, error: "Pengguna tidak ditemukan" };
    if (m.level > ctx.role.level) return { ok: false, error: "Tidak diizinkan" };
    await db.delete(siteMembers).where(and(eq(siteMembers.userId, userId), eq(siteMembers.siteId, ctx.site.id)));
    // Soft-delete the account if it no longer belongs to any site (content stays attributed).
    const [other] = await db.select().from(siteMembers).where(eq(siteMembers.userId, userId)).limit(1);
    if (!other) await db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, userId));
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "user.removed", entityType: "user", entityId: userId, summary: "Menghapus pengguna dari website" });
    revalidatePath("/admin/users");
    return { ok: true, message: "Pengguna dihapus dari website" };
  } catch (e) {
    return err(e);
  }
}

/** Emails a member a link to set a new password (e.g. accounts created by a restore or import). */
export async function sendPasswordResetLinkAction(userId: string): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("users.manage");
    if (userId === ctx.user.id) return { ok: false, error: "Ganti kata sandi Anda sendiri lewat halaman Profil." };
    const [m] = await db.select({ level: roles.level }).from(siteMembers).innerJoin(roles, eq(roles.id, siteMembers.roleId)).where(and(eq(siteMembers.userId, userId), eq(siteMembers.siteId, ctx.site.id)));
    if (!m) return { ok: false, error: "Pengguna bukan anggota website ini" };
    if (m.level > ctx.role.level) return { ok: false, error: "Tidak diizinkan" };
    const [user] = await db.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!user) return { ok: false, error: "Pengguna tidak ditemukan" };
    const { sendResetEmail } = await import("./password-reset");
    const r = await sendResetEmail(ctx.site.id, user, { byAdmin: ctx.user.name });
    if (!r.ok) return { ok: false, error: r.error };
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "user.password_reset_sent", entityType: "user", entityId: userId, summary: `Mengirim link reset kata sandi ke ${user.name}` });
    return { ok: true, message: r.logged ? "SMTP belum disetel: link hanya ditampilkan di log server (mode pengembangan)." : `Link reset kata sandi dikirim ke ${user.email}` };
  } catch (e) {
    return err(e);
  }
}

const profileSchema = z.object({
  name: z.string().trim().min(1).max(100),
  bio: z.string().max(1000).default(""),
  currentPassword: z.string().optional().default(""),
  newPassword: z.union([z.literal(""), password]).optional().default(""),
  confirmPassword: z.string().optional().default(""),
});

export async function updateProfileAction(input: z.input<typeof profileSchema>): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("dashboard.view");
    const v = profileSchema.parse(input);
    const patch: Partial<typeof users.$inferInsert> = { name: sanitizePlain(v.name), bio: v.bio };
    if (v.newPassword) {
      if (v.confirmPassword !== v.newPassword) return { ok: false, error: "Ulangi kata sandi baru tidak sama", fieldErrors: { confirmPassword: ["Tidak sama"] } };
      const [u] = await db.select().from(users).where(eq(users.id, ctx.user.id));
      if (!(await bcrypt.compare(v.currentPassword, u.passwordHash))) return { ok: false, error: "Kata sandi saat ini salah", fieldErrors: { currentPassword: ["Salah"] } };
      patch.passwordHash = await bcrypt.hash(v.newPassword, 12);
    }
    await db.update(users).set(patch).where(eq(users.id, ctx.user.id));
    let signedOut = 0;
    if (v.newPassword) {
      // A new password ends every other session (stolen cookies stop working).
      const [{ auth }, { revokeAllSessions }, { notifySecurity }] = await Promise.all([import("@/auth"), import("@/lib/sessions"), import("@/modules/notifications/service")]);
      signedOut = await revokeAllSessions(ctx.user.id, (await auth())?.sid);
      await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "user.password_changed", entityType: "user", entityId: ctx.user.id, summary: `Mengganti kata sandi (${signedOut} sesi lain dikeluarkan)` });
      await notifySecurity(ctx.user.id, "security.password_changed", "Kata sandi diganti", "Kata sandi akun Anda baru saja diganti dan semua perangkat lain sudah dikeluarkan. Kalau ini bukan Anda, segera atur ulang kata sandi.");
    }
    revalidatePath("/admin", "layout");
    return { ok: true, message: v.newPassword ? `Profil dan kata sandi diperbarui${signedOut ? `; ${signedOut} perangkat lain dikeluarkan` : ""}. Pakai kata sandi baru saat login berikutnya.` : "Profil diperbarui" };
  } catch (e) {
    return err(e);
  }
}
