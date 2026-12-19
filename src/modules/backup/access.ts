import "server-only";
import { getAdminContext } from "@/lib/rbac";

/** Backup/restore exposes and replaces the whole site: administrators only. */
export async function getBackupContext() {
  const ctx = await getAdminContext();
  if (!ctx || !ctx.can("settings.manage") || !(ctx.user.isSuperAdmin || ctx.role.level >= 80)) return null;
  return ctx;
}

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
