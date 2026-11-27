/**
 * Regras da sessão (Sprint 24.2, achado A-04 da auditoria AppSec; ASVS V7.1.1, V7.3.1, V7.3.2).
 * Decisão de 27/11/2026 (recomendação aprovada): no máximo 8 horas desde o login e saída depois de 1 hora sem uso.
 * Configurável no servidor (`SESSAO_MAX_HORAS`, `SESSAO_INATIVIDADE_MIN`), dentro de limites seguros.
 * Puro: usado pelo proxy e pelos testes. Sem dependências de servidor.
 */
export interface RegrasSessao {
  maxMs: number;
  inatividadeMs: number;
}

export const SESSAO_PADRAO = { maxHoras: 8, inatividadeMin: 60 } as const;
const LIMITES = { maxHoras: [1, 24], inatividadeMin: [5, 480] } as const;

type Ambiente = Record<string, string | undefined>;

function numeroEntre(valor: string | undefined, padrao: number, [min, max]: readonly [number, number]): number {
  const n = Number(valor);
  return Number.isFinite(n) && n >= min && n <= max ? n : padrao;
}

export function regrasSessao(env: Ambiente = process.env): RegrasSessao {
  const horas = numeroEntre(env.SESSAO_MAX_HORAS, SESSAO_PADRAO.maxHoras, LIMITES.maxHoras);
  const minutos = numeroEntre(env.SESSAO_INATIVIDADE_MIN, SESSAO_PADRAO.inatividadeMin, LIMITES.inatividadeMin);
  return { maxMs: horas * 3_600_000, inatividadeMs: minutos * 60_000 };
}

export type SituacaoSessao = "valida" | "expirada_duracao" | "expirada_inatividade";

/**
 * - `ultimoLogin`: quando a pessoa entrou (Supabase `last_sign_in_at`). Ausente ou ilegível = expirada (falha fechada).
 * - `ultimaAtividade`: último pedido feito (cookie do servidor). Ausente = sem informação (vale só a duração máxima).
 */
export function situacaoSessao(e: { agora: number; ultimoLogin: string | null | undefined; ultimaAtividade: string | null | undefined; regras: RegrasSessao }): SituacaoSessao {
  const login = e.ultimoLogin ? Date.parse(e.ultimoLogin) : Number.NaN;
  if (!Number.isFinite(login) || e.agora - login > e.regras.maxMs) return "expirada_duracao";
  const atividade = Number(e.ultimaAtividade);
  if (e.ultimaAtividade && Number.isFinite(atividade) && atividade > 0 && e.agora - atividade > e.regras.inatividadeMs) return "expirada_inatividade";
  return "valida";
}

/** Nome dos cookies: em produção, com o prefixo `__Host-` (achado A-09; exige HTTPS, caminho "/" e nenhum domínio). */
export const nomeCookie = (base: string, producao: boolean) => (producao ? `__Host-${base}` : base);
export const COOKIE_SESSAO = "sti-sessao";
export const COOKIE_ATIVIDADE = "sti-atividade";

export const MENSAGEM_SESSAO_EXPIRADA = "Sua sessão terminou por segurança. Entre de novo.";

/**
 * Opções do cookie da sessão do Supabase: só o servidor lê (httpOnly), só vai por HTTPS em produção, não acompanha
 * pedidos vindos de outros sites (lax), nome com `__Host-` em produção e validade de no máximo a duração da sessão.
 * Usado por `auth.ts` e pelo `proxy.ts` (o proxy não importa módulos de servidor).
 */
/**
 * O `@supabase/ssr` força a validade do cookie em 400 dias, ignorando a opção. Esta função limita a validade ao gravar
 * (sem mexer na remoção, que usa validade 0). Usada nos `setAll` do proxy e do `auth.ts`.
 */
export function limitarValidade<T extends { maxAge?: number }>(opcoes: T | undefined, regras: RegrasSessao = regrasSessao()): T | undefined {
  const maximo = Math.round(regras.maxMs / 1000);
  if (!opcoes || !opcoes.maxAge || opcoes.maxAge <= 0) return opcoes;
  return { ...opcoes, maxAge: Math.min(opcoes.maxAge, maximo) };
}

export function opcoesCookieSessao(producao: boolean, regras: RegrasSessao = regrasSessao()) {
  return {
    name: nomeCookie(COOKIE_SESSAO, producao),
    path: "/",
    sameSite: "lax" as const,
    httpOnly: true,
    secure: producao,
    maxAge: Math.round(regras.maxMs / 1000),
  };
}
