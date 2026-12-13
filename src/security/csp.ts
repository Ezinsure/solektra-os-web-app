/**
 * Content security policy for the built interface. Nothing loads from a third party: scripts,
 * styles, fonts, and images come from the same origin, and connections go to the same origin plus
 * the API when it is on another origin. Inline styles are allowed because components set style
 * attributes and the editor adds its own style element; inline scripts are not allowed.
 */
export function contentSecurityPolicy(apiUrl: string | undefined, options: { development?: boolean } = {}): string {
  const api = apiOrigin(apiUrl);
  const development = options.development === true;
  const directives = [
    "default-src 'self'",
    // The development server injects an inline script for hot reloading.
    development ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${api ? ` ${api}` : ""}${development ? " ws: wss:" : ""}`,
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  return directives.join("; ");
}

/** The origin of an absolute API address, or null when the API is on the same origin. */
export function apiOrigin(apiUrl: string | undefined): string | null {
  if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) return null;
  try {
    return new URL(apiUrl).origin;
  } catch {
    return null;
  }
}

/**
 * Headers a static host should send. `frame-ancestors` cannot be set in a meta tag, so a host
 * file is needed for it. The format suits Netlify and Cloudflare Pages; other hosts copy the values.
 */
export function hostHeaders(apiUrl: string | undefined): string {
  const policy = `${contentSecurityPolicy(apiUrl)}; frame-ancestors 'none'`;
  return [
    "/*",
    `  Content-Security-Policy: ${policy}`,
    "  X-Content-Type-Options: nosniff",
    "  Referrer-Policy: no-referrer",
    "  X-Frame-Options: DENY",
    "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
    "  Cross-Origin-Opener-Policy: same-origin",
    "",
    "/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "/index.html",
    "  Cache-Control: no-cache",
    "",
  ].join("\n");
}
