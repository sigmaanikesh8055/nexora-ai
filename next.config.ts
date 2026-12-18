import type { NextConfig } from "next";
const isNetlify = process.env.NETLIFY === "true";
const preview = ["deploy-preview", "branch-deploy"].includes(
  process.env.CONTEXT || "",
);
const rawOrigin =
  process.env.SITE_URL ||
  (isNetlify ? (preview ? process.env.DEPLOY_PRIME_URL : process.env.URL) : "");
let buildOrigin = "";
if (rawOrigin) {
  const url = new URL(rawOrigin);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
        url.protocol === "http:")
    )
  )
    throw new Error(
      "SITE_URL must be a trusted HTTPS origin without a path, credentials, query, or fragment.",
    );
  buildOrigin = url.origin;
}
const privateCache = [
  { key: "Cache-Control", value: "private, no-store, max-age=0" },
  { key: "Netlify-CDN-Cache-Control", value: "no-store" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];
const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: {
    NEXORA_BUILD_ORIGIN: buildOrigin,
    NEXORA_PRODUCTION_HOST: String(isNetlify && !preview),
    NEXORA_PREVIEW_BUILD: String(preview),
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value:
              "object-src 'none'; base-uri 'self'; form-action 'self'" +
              (isNetlify && !preview ? "; frame-ancestors 'self'" : ""),
          },
          ...(isNetlify
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
            : []),
        ],
      },
      ...[
        "/api/:path*",
        "/dashboard/:path*",
        "/business/:path*",
        "/learn/:path*",
        "/personal/:path*",
        "/projects/:path*",
        "/tasks/:path*",
        "/notes/:path*",
        "/assistant/:path*",
        "/automations/:path*",
        "/reports/:path*",
        "/profile/:path*",
        "/settings/:path*",
        "/billing/:path*",
        "/admin/:path*",
        "/signup",
        "/login",
        "/reset",
      ].map((source) => ({ source, headers: privateCache })),
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          { key: "Service-Worker-Allowed", value: "/" },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self'; connect-src 'self'",
          },
        ],
      },
      {
        source: "/offline.html",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};
export default nextConfig;
