import { apiOrigin, contentSecurityPolicy, hostHeaders } from "./csp";

describe("content security policy", () => {
  it("allows only the same origin for scripts, styles, fonts, and images", () => {
    const policy = contentSecurityPolicy("/api/v1");
    expect(policy).toContain("script-src 'self'");
    expect(policy).toContain("font-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).not.toMatch(/https?:\/\//);
  });

  it("never allows inline scripts or eval in the built policy", () => {
    const script = contentSecurityPolicy("/api/v1")
      .split("; ")
      .find((directive) => directive.startsWith("script-src"));
    expect(script).toBe("script-src 'self'");
  });

  it("adds the API origin only when it is on another origin", () => {
    expect(contentSecurityPolicy("https://api.solektra.example/api/v1")).toContain("connect-src 'self' https://api.solektra.example;");
    expect(contentSecurityPolicy("/api/v1")).toContain("connect-src 'self';");
    expect(apiOrigin("not a url")).toBeNull();
    expect(apiOrigin("https://api.solektra.example/api/v1")).toBe("https://api.solektra.example");
  });

  it("relaxes only the script rule and connections for development", () => {
    const policy = contentSecurityPolicy("/api/v1", { development: true });
    expect(policy).toContain("script-src 'self' 'unsafe-inline'");
    expect(policy).toContain("ws:");
  });

  it("writes host headers that forbid framing and cache assets", () => {
    const text = hostHeaders("/api/v1");
    expect(text).toContain("frame-ancestors 'none'");
    expect(text).toContain("X-Content-Type-Options: nosniff");
    expect(text).toContain("/index.html\n  Cache-Control: no-cache");
  });
});
