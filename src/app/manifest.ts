import type { MetadataRoute } from "next";

/** Torna o STI Atende instalável no celular (Android e iPhone), abrindo em tela cheia como um app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "STI Atende | SEMA-MT",
    short_name: "STI Atende",
    description: "Central de suporte de TI da SEMA-MT com assistente de IA",
    lang: "pt-BR",
    start_url: "/assistente",
    scope: "/",
    display: "standalone",
    background_color: "#1a202c",
    theme_color: "#1a202c",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icones/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Atalhos ao segurar o ícone do app (Android).
    shortcuts: [
      { name: "Novo chamado", url: "/chamados/novo", icons: [{ src: "/icones/icone-192.png", sizes: "192x192" }] },
      { name: "Chamados", url: "/chamados", icons: [{ src: "/icones/icone-192.png", sizes: "192x192" }] },
    ],
  };
}
