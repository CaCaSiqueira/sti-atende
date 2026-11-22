/**
 * Aviso "Dados fictícios para apresentação". Liga com a linha `apresentacao` da tabela parametros, valor
 * `{ "ativo": true }`; sem a linha, com outro valor ou com erro de leitura, o aviso não aparece.
 * Regra pura (testada); a leitura do banco fica em apresentacao-repo.ts.
 */
export const CHAVE_APRESENTACAO = "apresentacao";

export function apresentacaoLigada(valor: unknown): boolean {
  return typeof valor === "object" && valor !== null && (valor as { ativo?: unknown }).ativo === true;
}
