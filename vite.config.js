import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  const origins = (s) =>
    (s || "")
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((v) => {
        const u = new URL(v);
        if (
          !["http:", "https:"].includes(u.protocol) ||
          u.origin !== v.replace(/\/$/, "")
        )
          throw new Error(`Expected HTTP(S) origin: ${v}`);
        return u.origin;
      });
  const bases = origins(env.API_BASE);
  const apis = [...new Set([...bases, ...origins(env.CSP_API)])]
    .flatMap((v) => [v, v.replace(/^http/, "ws")])
    .join(" ");
  const statics = origins(env.CSP_STATIC);
  const bg = env.BACKGROUND_IMAGE ? new URL(env.BACKGROUND_IMAGE) : null;
  if (bg && !["http:", "https:"].includes(bg.protocol))
    throw new Error("BACKGROUND_IMAGE must be HTTP(S)");
  if (bg) statics.push(bg.origin);
  const csp = `default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: ${bases.join(" ")} ${statics.join(" ")}; font-src 'self'; connect-src 'self' ${apis}; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'`;
  return {
    base: "./",
    plugins: [
      vue(),
      {
        name: "runtime-settings",
        transformIndexHtml(html) {
          const tags = [];
          if (bases.length)
            tags.push({
              tag: "meta",
              attrs: { name: "apiBase", content: bases.join(",") },
              injectTo: "head-prepend",
            });
          if (bg)
            tags.push({
              tag: "meta",
              attrs: { name: "backgroundImage", content: bg.href },
              injectTo: "head",
            });
          if (bases.length && mode === "production")
            tags.push({
              tag: "meta",
              attrs: { "http-equiv": "Content-Security-Policy", content: csp },
              injectTo: "head-prepend",
            });
          return {
            html: env.TITLE
              ? html.replace(
                  /<title>[^<]*<\/title>/,
                  () => `<title>${escape(env.TITLE)}</title>`,
                )
              : html,
            tags,
          };
        },
      },
    ],
  };
});
