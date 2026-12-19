import "server-only";

/** Origins are deployment configuration, not visitor-supplied Host/forwarded-host values. */
export function cleanSiteOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    if (
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      u.pathname !== "/" ||
      !(u.protocol === "https:" || (loopback && u.protocol === "http:"))
    )
      return null;
    return u.origin;
  } catch {
    return null;
  }
}
export function deploymentOrigin(): string | null {
  const fixed = cleanSiteOrigin(process.env.SITE_URL);
  if (fixed) return fixed;
  if (process.env.NETLIFY === "true")
    return (
      cleanSiteOrigin(
        process.env.CONTEXT === "deploy-preview" ||
          process.env.CONTEXT === "branch-deploy"
          ? process.env.DEPLOY_PRIME_URL
          : process.env.URL,
      ) || cleanSiteOrigin(process.env.NEXORA_BUILD_ORIGIN)
    );
  const id = process.env.E2B_SANDBOX_ID;
  if (id && /^[a-z0-9-]{6,90}$/.test(id)) return `https://3000-${id}.e2b.app`;
  return cleanSiteOrigin(process.env.NEXORA_BUILD_ORIGIN);
}
export function siteOrigin() {
  return deploymentOrigin() || "http://localhost:3000";
}
export function searchableDeployment() {
  const base = deploymentOrigin();
  return (
    !!base &&
    base.startsWith("https://") &&
    (Boolean(cleanSiteOrigin(process.env.SITE_URL)) ||
      process.env.NETLIFY === "true" ||
      process.env.NEXORA_PRODUCTION_HOST === "true") &&
    !["deploy-preview", "branch-deploy"].includes(process.env.CONTEXT || "") &&
    process.env.NEXORA_PREVIEW_BUILD !== "true" &&
    process.env.INDEX_PUBLIC_SITE !== "false"
  );
}
export function validRequestOrigin(req: Request) {
  const value = req.headers.get("origin");
  const fetchSite = req.headers.get("sec-fetch-site");
  if (!value) return fetchSite !== "cross-site";
  const origin = cleanSiteOrigin(value);
  if (!origin) return false;
  const target = new URL(req.url);
  const configured =
    cleanSiteOrigin(process.env.SITE_URL) ||
    (process.env.NETLIFY === "true" ||
    process.env.NEXORA_PRODUCTION_HOST === "true"
      ? deploymentOrigin()
      : null);
  if (configured && origin === configured) return true;
  if (origin === deploymentOrigin()) return true;
  // Only the platform's own preview host is accepted; do not trust an arbitrary forwarded host.
  if (
    process.env.NETLIFY === "true" &&
    origin === cleanSiteOrigin(process.env.DEPLOY_PRIME_URL)
  )
    return true;
  if (!configured && origin === target.origin) return true;
  // Next may construct req.url from the listening address (0.0.0.0 or localhost),
  // while the browser used the loopback Host it actually connected to. A fixed
  // public deployment never needs this exception, and forwarded Host is not used.
  const browserOrigin = new URL(origin);
  if (
    !configured &&
    browserOrigin.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(browserOrigin.hostname) &&
    browserOrigin.host === req.headers.get("host")?.toLowerCase()
  )
    return true;
  // In an unpinned preview a reverse proxy may rewrite its internal URL. Fetch Metadata
  // is browser-controlled; an unrelated website cannot turn a cross-site fetch into same-origin.
  return (
    !configured &&
    fetchSite === "same-origin" &&
    new URL(origin).protocol === "https:"
  );
}
export function sessionIsSecure(req: Request) {
  const u = new URL(req.url);
  if (u.protocol === "https:") return true;
  const origin = req.headers.get("origin");
  if (origin && validRequestOrigin(req) && origin.startsWith("https://"))
    return true;
  if (
    process.env.SITE_URL?.startsWith("https://") ||
    process.env.NETLIFY === "true"
  )
    return true;
  return (
    !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) ||
    ((process.env.TRUST_PROXY_HEADERS === "true" ||
      Boolean(process.env.E2B_SANDBOX_ID)) &&
      req.headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https")
  );
}
