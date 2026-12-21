"use server";
import { cookies } from "next/headers";
import { auth, signOut } from "@/auth";
import { revokeSession } from "@/lib/sessions";
import { ADMIN_SITE_COOKIE, getAdminContext, sendToLogin } from "@/lib/rbac";
import { isLoginHidden } from "@/lib/admin-path";
import { db } from "@/db";
import { siteMembers } from "@/db/schema";
import { and, eq } from "drizzle-orm";

/** Switches the managed site. The caller reloads the dashboard (see login action for why not redirect()). */
export async function switchSiteAction(siteId: string): Promise<boolean> {
  const ctx = await getAdminContext();
  if (!ctx) sendToLogin();
  if (!ctx.user.isSuperAdmin) {
    const [m] = await db.select().from(siteMembers).where(and(eq(siteMembers.userId, ctx.user.id), eq(siteMembers.siteId, siteId)));
    if (!m) return false;
  }
  (await cookies()).set(ADMIN_SITE_COOKIE, siteId, { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" });
  return true;
}

export async function logoutAction() {
  const session = await auth();
  if (session?.sid && session.user?.id) await revokeSession(session.user.id, session.sid);
  await signOut({ redirectTo: isLoginHidden() ? "/" : "/login" });
}
