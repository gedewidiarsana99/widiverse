/**
 * One address per site: www.example.com and example.com show the same content,
 * so visitors and search engines on the other variant are sent to the one in
 * Settings → URL website. Pure module, also used by proxy.ts for the header name.
 */

/** Request header set by src/proxy.ts: the path and query the visitor asked for. */
export const REQUEST_PATH_HEADER = "x-cms-path";

const bare = (host: string) => host.replace(/^www\./, "");

/** Where to redirect, or null when the host is fine (or is another domain altogether). */
export function canonicalRedirect(siteUrl: string, requestHost: string, path: string | null): string | null {
  // Previews need the session cookie of the host the editor signed in on.
  if (!siteUrl || !path || !path.startsWith("/") || path.startsWith("/preview/")) return null;
  let base: URL;
  try {
    base = new URL(siteUrl);
  } catch {
    return null;
  }
  const host = requestHost.toLowerCase().replace(/:\d+$/, "");
  if (host === base.hostname || bare(host) !== bare(base.hostname)) return null;
  // Joined as text: a path such as "//other.com" must never become the host.
  return base.origin + path;
}
