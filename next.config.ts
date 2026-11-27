import type { NextConfig } from "next";

/**
 * Proteções do navegador (revisão de segurança, Sprint 21; política de scripts completa na Sprint 24.2, achado A-07):
 * - ninguém pode abrir o sistema dentro de outro site (moldura usada para enganar quem clica);
 * - scripts, estilos, imagens e conexões só do próprio sistema (nada de outro domínio);
 * - o navegador não "adivinha" o tipo dos arquivos; endereços só vão inteiros para o próprio sistema;
 * - câmera, microfone, localização e pagamento ficam desligados (o sistema não usa);
 * - só HTTPS (a Vercel já serve assim; o cabeçalho fixa a regra no navegador).
 * Sem nonce: o guia do Next.js diz que nonce é incompatível com o pré-carregamento parcial (cacheComponents e
 * partialPrefetching) que o app usa. Por isso os scripts escritos dentro das páginas (os do próprio Next.js) seguem
 * permitidos ('unsafe-inline'): é o risco residual documentado. O ASVS nível 2 pede política global com allowlist,
 * object-src 'none' e base-uri 'none'. No desenvolvimento, o React precisa de 'unsafe-eval'.
 */
const DESENVOLVIMENTO = process.env.NODE_ENV === "development";
export const POLITICA_SCRIPTS = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DESENVOLVIMENTO ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "media-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");
/** Prints dos chamados: nada executa, mesmo aberto direto no navegador (achado A-08: antes era sobrescrita). */
export const POLITICA_PRINTS = "default-src 'none'; sandbox; frame-ancestors 'none'";

const CABECALHOS_SEGURANCA = [
  { key: "Content-Security-Policy", value: POLITICA_SCRIPTS },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    const semCsp = CABECALHOS_SEGURANCA.filter((c) => c.key !== "Content-Security-Policy");
    return [
      // Tudo, menos os prints (que têm a política própria, mais restrita).
      { source: "/:path((?!api/anexos/).*)", headers: CABECALHOS_SEGURANCA },
      { source: "/api/anexos/:path*", headers: [...semCsp, { key: "Content-Security-Policy", value: POLITICA_PRINTS }] },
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
