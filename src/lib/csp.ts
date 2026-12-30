/**
 * Content-Security-Policy, set by src/proxy.ts.
 *
 * - "admin": scripts only from this site, and pages can only send data back to
 *   it, so injected markup cannot load outside code or leak data to it.
 * - "site": owners may add Google Analytics, Tag Manager, AdSense, Turnstile or
 *   their own code, so any HTTPS script is allowed. It still blocks plugins,
 *   <base> hijacking, plain-HTTP scripts and framing by other sites.
 *
 * Inline scripts stay allowed: the theme, Tag Manager and custom code need them.
 * CSP=off in the environment switches the header off.
 */
const dev = process.env.NODE_ENV !== "production";

export function contentSecurityPolicy(area: "admin" | "site"): string | null {
  if (process.env.CSP === "off") return null;
  const secure = /^https:/i.test(process.env.AUTH_URL || process.env.APP_URL || "");
  const ws = dev ? " ws: wss:" : "";
  const shared = [
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    // Old articles with http:// images keep working on an HTTPS site.
    ...(!dev && secure ? ["upgrade-insecure-requests"] : []),
  ];
  const rules =
    area === "admin"
      ? [
          "default-src 'self'",
          `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https: http:",
          "media-src 'self' blob: https:",
          "font-src 'self' data:",
          `connect-src 'self'${ws}`,
          "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
          "form-action 'self'",
        ]
      : [
          "default-src 'self' https: data: blob:",
          "script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:",
          "style-src 'self' 'unsafe-inline' https:",
          "img-src 'self' data: blob: https: http:",
          `connect-src 'self' https: wss:${ws}`,
          "form-action 'self' https:",
        ];
  return [...rules, ...shared].join("; ");
}
