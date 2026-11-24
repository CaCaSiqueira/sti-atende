/**
 * Barra de abas do celular (Sprint 22). Regras puras, sem ícones, para os testes rodarem no Node.
 * As telas que não viram aba continuam na gaveta, aberta pela aba "Menu".
 */

/** Ordem combinada: Assistente · Chamados · Visão geral (só STI) · Novo. */
export const ORDEM_ABAS = ["/assistente", "/chamados", "/visao-geral", "/chamados/novo"] as const;

/** Das telas que o perfil pode ver, as que viram aba, na ordem combinada. */
export function abasDoCelular<T extends { href: string }>(visiveis: T[]): T[] {
  return ORDEM_ABAS.flatMap((href) => visiveis.filter((i) => i.href === href));
}

/**
 * A aba "Menu" fica marcada quando a tela atual não é nenhuma das abas (ex.: Catálogo, Configurações).
 * `pathname` null = rota ainda desconhecida (pré-renderização): nada marcado.
 */
export function menuMarcado(pathname: string | null, abas: { href: string }[], ativo: (href: string) => boolean): boolean {
  return pathname !== null && !abas.some((a) => ativo(a.href));
}
