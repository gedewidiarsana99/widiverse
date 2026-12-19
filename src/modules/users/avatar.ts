/**
 * Profile photos. Stored apart from the media library under
 * avatars/<userId>/<random>.webp as a 512×512 WebP; the previous file is removed
 * when a new photo is saved or the photo is deleted.
 */
import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { roles, siteMembers, users } from "@/db/schema";
import { storage } from "@/lib/storage";
import { logActivity } from "@/lib/activity";
import type { AdminContext } from "@/lib/rbac";

export const AVATAR_SIZE = 512;
export const MAX_AVATAR_BYTES = 8 * 1024 * 1024;

export class AvatarError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Own photo: always allowed. Someone else's: users.manage, same site, role not above yours. */
export async function assertCanEditAvatar(ctx: AdminContext, userId: string) {
  if (userId === ctx.user.id) return;
  if (!ctx.can("users.manage")) throw new AvatarError("Anda tidak boleh mengubah foto pengguna lain.", 403);
  const [target] = await db
    .select({ isSuperAdmin: users.isSuperAdmin, level: roles.level })
    .from(users)
    .leftJoin(siteMembers, and(eq(siteMembers.userId, users.id), eq(siteMembers.siteId, ctx.site.id)))
    .leftJoin(roles, eq(roles.id, siteMembers.roleId))
    .where(eq(users.id, userId));
  if (!target) throw new AvatarError("Pengguna tidak ditemukan.", 404);
  if (ctx.user.isSuperAdmin) return;
  if (target.isSuperAdmin || target.level === null || target.level > ctx.role.level) throw new AvatarError("Anda tidak boleh mengubah foto pengguna ini.", 403);
}

/** Storage key of a photo this module created, or null (external URL / media library image). */
function ownKey(url: string | null, userId: string): string | null {
  const m = url?.match(/(?:^|\/)(avatars\/([0-9a-f-]{36})\/[a-z0-9]+\.webp)$/i);
  return m && m[2] === userId ? m[1] : null;
}

async function removeOld(url: string | null, userId: string) {
  const key = ownKey(url, userId);
  if (key) await storage().delete(key).catch(() => undefined);
}

export async function saveAvatar(ctx: AdminContext, userId: string, file: File): Promise<string> {
  if (file.size === 0) throw new AvatarError("File kosong.");
  if (file.size > MAX_AVATAR_BYTES) throw new AvatarError("Ukuran foto maksimal 8 MB.");
  const input = Buffer.from(await file.arrayBuffer());

  let output: Buffer;
  try {
    const img = sharp(input, { failOn: "error" }).rotate();
    const meta = await img.metadata();
    if (!meta.width || !meta.height || !["jpeg", "png", "webp", "gif", "avif", "heif"].includes(meta.format ?? "")) throw new Error("format");
    // Clients send an already-cropped square; "cover" also handles any other image.
    output = await img.resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "attention" }).webp({ quality: 86 }).toBuffer();
  } catch {
    throw new AvatarError("File bukan gambar yang didukung (JPG, PNG, WebP, GIF, AVIF).");
  }

  const [before] = await db.select({ avatarUrl: users.avatarUrl, name: users.name }).from(users).where(eq(users.id, userId));
  if (!before) throw new AvatarError("Pengguna tidak ditemukan.", 404);
  const url = await storage().put(`avatars/${userId}/${randomBytes(6).toString("hex")}.webp`, output, "image/webp");
  await db.update(users).set({ avatarUrl: url, updatedAt: new Date() }).where(eq(users.id, userId));
  await removeOld(before.avatarUrl, userId);
  await logActivity({
    siteId: ctx.site.id,
    userId: ctx.user.id,
    action: "user.avatar_updated",
    entityType: "user",
    entityId: userId,
    summary: userId === ctx.user.id ? "Mengganti foto profil" : `Mengganti foto profil ${before.name}`,
  });
  return url;
}

export async function deleteAvatar(ctx: AdminContext, userId: string) {
  const [before] = await db.select({ avatarUrl: users.avatarUrl, name: users.name }).from(users).where(eq(users.id, userId));
  if (!before) throw new AvatarError("Pengguna tidak ditemukan.", 404);
  await db.update(users).set({ avatarUrl: null, updatedAt: new Date() }).where(eq(users.id, userId));
  await removeOld(before.avatarUrl, userId);
  await logActivity({
    siteId: ctx.site.id,
    userId: ctx.user.id,
    action: "user.avatar_removed",
    entityType: "user",
    entityId: userId,
    summary: userId === ctx.user.id ? "Menghapus foto profil" : `Menghapus foto profil ${before.name}`,
  });
}
