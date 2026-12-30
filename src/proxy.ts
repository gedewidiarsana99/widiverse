/**
 * Custom admin addresses (see src/lib/admin-path.ts).
 *  - /<ADMIN_LOGIN_PATH>  → internal /login
 *  - /<ADMIN_PATH>/...    → internal /admin/...   (404 without a session cookie)
 *  - /login and /admin/... are never served directly once a custom address is set.
 * Hidden paths are rewritten to a path that renders the site's normal 404 page,
 * so they look exactly like any other missing page.
 *
 * Also sets the Content-Security-Policy (src/lib/csp.ts) on every page, and passes
 * the requested path to the site layout (www redirect, src/lib/canonical-host.ts).
 */
import { NextResponse, type NextRequest } from "next/server";
import { adminSlug, loginSlug } from "@/lib/admin-path";
import { contentSecurityPolicy } from "@/lib/csp";
import { REQUEST_PATH_HEADER } from "@/lib/canonical-host";

const HIDDEN = "/__cms-not-found";

/**
 * In production the proxy runs again for the rewritten path (e.g. /login), which
 * would hide it. Rewrites carry this per-process random token so that second pass
 * lets them through; a visitor cannot guess it.
 */
const g = globalThis as unknown as { __cmsRewriteToken?: string };
const TOKEN = (g.__cmsRewriteToken ??= crypto.randomUUID());
const TOKEN_HEADER = "x-cms-rewrite";

const hasSessionCookie = (req: NextRequest) =>
  req.cookies.getAll().some((c) => /^(__Secure-)?authjs\.session-token(\.\d+)?$/.test(c.name));

const under = (path: string, base: string) => path === base || path.startsWith(base + "/");

export function proxy(req: NextRequest) {
  const res = route(req);
  const admin = adminSlug() || "admin";
  const login = loginSlug() || "login";
  const { pathname } = req.nextUrl;
  const internal = req.headers.get(TOKEN_HEADER) === TOKEN && (under(pathname, "/admin") || under(pathname, "/login"));
  // Without a session a custom admin address answers 404; its headers must not give it away.
  const adminPage = under(pathname, `/${admin}`) && (!adminSlug() || hasSessionCookie(req));
  const csp = contentSecurityPolicy(internal || adminPage || under(pathname, `/${login}`) ? "admin" : "site");
  if (csp) res.headers.set("Content-Security-Policy", csp);
  return res;
}

function route(req: NextRequest) {
  const admin = adminSlug();
  const login = loginSlug();
  // Second pass of a rewrite: the headers were already set in the first one.
  if (req.headers.get(TOKEN_HEADER) === TOKEN) return NextResponse.next();

  const { pathname, search } = req.nextUrl;
  const forward = new Headers(req.headers);
  forward.set(REQUEST_PATH_HEADER, pathname + search);
  const pass = () => NextResponse.next({ request: { headers: forward } });
  if (!admin && !login) return pass();

  const rewrite = (path: string) => {
    const headers = new Headers(forward);
    headers.set(TOKEN_HEADER, TOKEN);
    return NextResponse.rewrite(new URL(path, req.url), { request: { headers } });
  };
  const hide = () => rewrite(HIDDEN);
  const to = (path: string) => rewrite(path + search);

  if (login) {
    if (pathname === `/${login}` || pathname === `/${login}/`) return to("/login");
    // Forgot / reset password pages under the login address.
    if (pathname === `/${login}/lupa-sandi` || pathname === `/${login}/reset`) return to(`/login${pathname.slice(login.length + 1)}`);
    if (under(pathname, "/login")) return hide();
    // Auth.js pages that would redirect to (and so reveal) the login address.
    if (pathname.startsWith("/api/auth/signin") || pathname.startsWith("/api/auth/error")) return hide();
  }

  if (admin) {
    if (under(pathname, `/${admin}`)) {
      if (!hasSessionCookie(req)) return hide();
      return to("/admin" + pathname.slice(admin.length + 1));
    }
    if (under(pathname, "/admin")) return hide();
  } else if (login && under(pathname, "/admin") && !hasSessionCookie(req)) {
    return hide();
  }

  return pass();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|uploads/|api/backup/|api/import/|favicon.ico|sitemap.xml|robots.txt|feed.xml).*)"],
};
