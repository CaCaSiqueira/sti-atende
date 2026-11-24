import type { NextConfig } from "next";

/**
 * Proteções do navegador (revisão de segurança, Sprint 21):
 * - ninguém pode abrir o sistema dentro de outro site (moldura usada para enganar quem clica);
 * - o navegador não "adivinha" o tipo dos arquivos; endereços só vão inteiros para o próprio sistema;
 * - câmera, microfone, localização e pagamento ficam desligados (o sistema não usa);
 * - só HTTPS (a Vercel já serve assim; o cabeçalho fixa a regra no navegador).
 */
const CABECALHOS_SEGURANCA = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: CABECALHOS_SEGURANCA },
      // App no celular (Sprint 22): o service worker sempre atualizado e restrito à própria origem.
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  // O Assistente IA é a porta de entrada, como no protótipo.
  async redirects() {
    return [{ source: "/", destination: "/assistente", permanent: false }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
