import { timingSafeEqual } from "node:crypto";

/**
 * Quem vê o quê em /api/health (Sprint 24.2, achado A-11; ASVS V13.4.5 e V3.5.3). Puro, testado.
 * - Público (monitoramento, conferência da versão depois de publicar): só status, versão e hora.
 * - Detalhes (commit, memória, modelo de IA, cada verificação): STI com o segundo fator, ou o agendamento diário
 *   com a senha própria (`CRON_SECRET`; a Vercel envia `Authorization: Bearer <CRON_SECRET>`).
 * - Limpeza dos registros vencidos: com `CRON_SECRET` configurado, só o agendamento dispara; sem ele, continua como
 *   antes (no máximo uma vez a cada 6 h), para não parar a retenção.
 */
export function cronAutorizado(autorizacao: string | null, segredo: string | undefined): boolean {
  if (!segredo || segredo.length < 16 || !autorizacao) return false;
  const esperado = Buffer.from(`Bearer ${segredo}`);
  const recebido = Buffer.from(autorizacao);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

export const podeLimpar = (cron: boolean, segredo: string | undefined) => (segredo ? cron : true);

export function resumoPublico<T extends { status: string; versao: string; geradoEm: string }>(r: T) {
  return { status: r.status, versao: r.versao, geradoEm: r.geradoEm };
}
