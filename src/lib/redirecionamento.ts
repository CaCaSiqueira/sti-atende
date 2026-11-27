/**
 * Destino depois do login (parâmetro `voltar`). Só caminhos da própria origem: nada de outro domínio.
 * Correção do achado A-02 da auditoria AppSec (Sprint 24.1): o filtro antigo aceitava `/\host` e `/<tab>/host`,
 * que o navegador transforma em `//host` (outro site). Agora:
 * - recusa barra invertida e qualquer caractere de controle ou espaço em branco;
 * - resolve o caminho como o navegador faria e confere que a origem continua a mesma.
 * Função pura: usada pelo formulário de login e pelos testes.
 */
export const DESTINO_PADRAO = "/assistente";

const BASE = "https://sti-atende.invalid";

export function destinoSeguro(voltar: string | null | undefined): string {
  if (!voltar || voltar.length > 2_000) return DESTINO_PADRAO;
  if (!voltar.startsWith("/") || voltar.startsWith("//")) return DESTINO_PADRAO;
  if (/[\\\s\u0000-\u001f\u007f]/.test(voltar)) return DESTINO_PADRAO;
  let url: URL;
  try {
    url = new URL(voltar, BASE);
  } catch {
    return DESTINO_PADRAO;
  }
  if (url.origin !== BASE) return DESTINO_PADRAO;
  // Nunca volta para a própria tela de login ou para as APIs.
  if (url.pathname === "/login" || url.pathname.startsWith("/api/")) return DESTINO_PADRAO;
  return `${url.pathname}${url.search}${url.hash}`;
}
