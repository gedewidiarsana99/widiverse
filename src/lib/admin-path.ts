/**
 * Custom admin addresses.
 *
 *   ADMIN_PATH        public address of the dashboard  (e.g. "ruang-kerja-7f3k")
 *   ADMIN_LOGIN_PATH  public address of the login form (e.g. "pintu-9q2m4x")
 *
 * When set, `/admin` and `/login` always answer 404 (even when signed in); the
 * real routes are reached only through the custom addresses, which src/proxy.ts
 * rewrites internally. Internally the routes still live in app/admin and
 * app/login, so code keeps using "/admin/..." paths and wraps every link,
 * redirect and router.push in `adminUrl()`.
 *
 * Pure module: safe in proxy.ts, server code and client components.
 */
const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$/;

/** First path segments the custom addresses must never use. */
const RESERVED = new Set(["admin", "login", "api", "uploads", "category", "tag", "author", "search", "archive", "preview", "blog", "page", "_next", "feed.xml", "sitemap.xml", "robots.txt"]);

declare global {
  interface Window { __cmsAdminBase?: string }
}

function readSlug(name: "ADMIN_PATH" | "ADMIN_LOGIN_PATH"): string | null {
  if (typeof process === "undefined" || !process.env) return null;
  const raw = (process.env[name] ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!raw) return null;
  if (!SLUG_RE.test(raw) || RESERVED.has(raw.toLowerCase())) {
    console.warn(`[cms] ${name} "${raw}" diabaikan: pakai 6–64 karakter (huruf, angka, - atau _) dan bukan nama sistem.`);
    return null;
  }
  return raw;
}

/** Custom dashboard segment, or null when the dashboard stays at /admin. */
export const adminSlug = () => readSlug("ADMIN_PATH");
/** Custom login segment, or null when login stays at /login. */
export const loginSlug = () => {
  const s = readSlug("ADMIN_LOGIN_PATH");
  return s && s === adminSlug() ? null : s;
};

export const isLoginHidden = () => loginSlug() !== null;

/** Public path of the login page. */
export function loginPath(): string {
  const s = loginSlug();
  return s ? `/${s}` : "/login";
}

/** Public base of the dashboard ("/admin" or "/<ADMIN_PATH>"). */
export function adminBase(): string {
  if (typeof window !== "undefined") {
    // Set by the admin layout (only ever sent to signed-in admins).
    if (window.__cmsAdminBase) return window.__cmsAdminBase;
    // Fallback: admin pages always live directly under the base segment.
    const first = location.pathname.split("/")[1];
    return first ? `/${first}` : "/admin";
  }
  const s = adminSlug();
  return s ? `/${s}` : "/admin";
}

/** Maps an internal "/admin/..." path to its public address. Other paths pass through. */
export function adminUrl(path: string): string {
  if (path !== "/admin" && !path.startsWith("/admin/") && !path.startsWith("/admin?")) return path;
  return adminBase() + path.slice("/admin".length);
}

/** Inline script for the admin layout so client components know the public base. */
export const adminBaseScript = () => `window.__cmsAdminBase=${JSON.stringify(adminBase())};`;
