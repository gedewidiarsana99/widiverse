import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Ignored by browsers on plain-HTTP responses, so harmless for local `next start`.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["@electric-sql/pglite", "sharp", "pg"],
  // The tracer finds sharp's .node file but not the libvips libraries next to it
  // (DLL / .so, in @img/sharp-libvips-*), which breaks image uploads in the
  // standalone output (Docker, cPanel). Ship the whole platform packages.
  outputFileTracingIncludes: {
    "/*": ["./node_modules/@img/**/*", "./node_modules/sharp/**/*"],
  },
  experimental: {
    authInterrupts: true,
    serverActions: { bodySizeLimit: "4mb" },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
