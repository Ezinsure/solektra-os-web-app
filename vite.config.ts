/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { contentSecurityPolicy, hostHeaders } from "./src/security/csp";

/**
 * Puts the content security policy in the built page and writes the headers file a static host
 * needs. The development and preview servers send the same policy as a header.
 */
function security(apiUrl: string | undefined): Plugin {
  return {
    name: "solektra-security",
    transformIndexHtml: {
      order: "post",
      handler(html, context) {
        if (context.server) return html;
        const tag = `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(apiUrl)}" />`;
        return html.replace("<head>", `<head>\n    ${tag}`);
      },
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "_headers", source: hostHeaders(apiUrl) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const apiUrl = loadEnv(mode, process.cwd(), "VITE_").VITE_API_URL;
  return {
    plugins: [react(), tailwindcss(), security(apiUrl)],
    server: {
      port: 5173,
      proxy: {
        "/api": "http://localhost:3000",
      },
      headers: { "Content-Security-Policy": contentSecurityPolicy(apiUrl, { development: true }) },
    },
    preview: {
      headers: { "Content-Security-Policy": `${contentSecurityPolicy(apiUrl)}; frame-ancestors 'none'` },
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./src/test/setup.ts",
    },
  };
});
