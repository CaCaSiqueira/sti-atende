import type { Perfil } from "./perfil.ts";

/**
 * Autenticação em dois fatores (MFA) — Sprint 24.2, achado A-03 (ASVS V6.3.3).
 * Decisão de 27/11/2026 (recomendação aprovada): obrigatória para o perfil STI, com aplicativo autenticador (TOTP,
 * recurso gratuito do Supabase). Para externo e servidor fica para decisão futura.
 * Puro: usado pelo proxy, pelas rotas e pelos testes.
 */
export const exigeMfa = (perfil: Perfil | null | undefined): boolean => perfil === "sti";

/** O que a STI pode abrir antes de confirmar o segundo fator: a própria tela do MFA, sair e os dados mínimos da conta. */
export const ROTAS_LIVRES_SEM_MFA = ["/mfa", "/api/auth/mfa", "/api/auth/logout", "/api/eu"];

export const liberadaSemMfa = (pathname: string): boolean => ROTAS_LIVRES_SEM_MFA.some((r) => pathname === r || pathname.startsWith(`${r}/`));

/** Código do aplicativo autenticador: 6 dígitos. */
export const codigoTotpValido = (codigo: unknown): codigo is string => typeof codigo === "string" && /^\d{6}$/.test(codigo);

export const MENSAGEM_MFA_PENDENTE = "Confirme o segundo fator (aplicativo autenticador) para continuar.";
