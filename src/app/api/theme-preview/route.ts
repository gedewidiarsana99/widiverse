import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/rbac";
import { THEME_PREVIEW_COOKIE } from "@/modules/public/queries";
import { adminUrl } from "@/lib/admin-path";

/** Starts (?key=…) or ends (?exit=1) an admin-only theme preview, then opens the homepage. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const res = NextResponse.redirect(new URL("/", url));
  if (url.searchParams.get("exit")) {
    res.cookies.delete(THEME_PREVIEW_COOKIE);
    return res;
  }
  const ctx = await getAdminContext();
  const key = url.searchParams.get("key") ?? "";
  if (!ctx?.can("themes.manage") || !/^[a-z0-9-]{1,40}$/.test(key)) return NextResponse.redirect(new URL(adminUrl("/admin"), url));
  res.cookies.set(THEME_PREVIEW_COOKIE, key, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 3600 });
  return res;
}
