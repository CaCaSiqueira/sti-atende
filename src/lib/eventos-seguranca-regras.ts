import { createHmac } from "node:crypto";

/**
 * Regras puras dos eventos de segurança da aplicação (Sprint 24.2, achado A-10; ASVS V16.3.1, V16.3.2, V16.2.5).
 * Sem dado pessoal: o IP vira um resumo irreversível sem a chave (HMAC-SHA256); o detalhe só aceita valores curtos.
 */
export const TIPOS_EVENTO_SEGURANCA = [
  "login_sucesso",
  "login_falha",
  "login_bloqueado",
  "logout",
  "mfa_inscricao",
  "mfa_verificado",
  "mfa_falha",
  "senha_trocada",
  "senha_troca_falha",
  "acesso_negado",
] as const;
export type TipoEventoSeguranca = (typeof TIPOS_EVENTO_SEGURANCA)[number];

/** IP pseudonimizado: HMAC-SHA256 com a chave do servidor, 16 caracteres hexadecimais. Sem IP, sem resumo. */
export function pseudonimizarIp(ip: string | null | undefined, chave: string): string | null {
  if (!ip || ip === "local" || !chave) return null;
  return createHmac("sha256", chave).update(ip).digest("hex").slice(0, 16);
}

const METODOS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
export const metodoValido = (m: string | null | undefined) => (m && METODOS.has(m.toUpperCase()) ? m.toUpperCase() : null);

/** Detalhe: só chaves e valores curtos (nada de texto livre); o resto é descartado. */
export function detalheSeguro(d: Record<string, unknown> | undefined): Record<string, string | number | boolean | null> {
  const saida: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(d ?? {}).slice(0, 10)) {
    if (!/^[a-z_]{1,30}$/.test(k)) continue;
    if (v === null || typeof v === "number" || typeof v === "boolean") saida[k] = v;
    else if (typeof v === "string" && /^[\w .:/-]{0,60}$/.test(v)) saida[k] = v;
  }
  return saida;
}

/** Rota sem a parte variável muito longa (máximo de 200 caracteres) e sem consulta (a query pode ter termo de busca). */
export const rotaSegura = (rota: string | null | undefined) => (rota ? rota.split("?")[0].slice(0, 200) : null);
