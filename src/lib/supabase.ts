import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MENSAGEM_BLOQUEADO, modoDoSistema } from "./ambiente";

/**
 * Cliente Supabase do servidor, com a chave secreta.
 * Nunca é enviado ao navegador ("server-only" quebra o build se alguém tentar importar no cliente).
 * Retorna null só no modo demonstração (nenhuma chave, fora da Vercel): as telas usam dados de exemplo em memória.
 * Com a configuração incompleta, ou sem chaves na Vercel, lança erro: nunca cai para a memória em produção.
 */
let cliente: SupabaseClient | null | undefined;

export function obterSupabase(): SupabaseClient | null {
  if (cliente !== undefined) return cliente;
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SECRET_KEY;
  if (url && chave && modoDoSistema() === "normal") {
    cliente = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
    return cliente;
  }
  if (modoDoSistema() === "demonstracao") return (cliente = null);
  throw new Error(MENSAGEM_BLOQUEADO);
}

export function bancoConfigurado(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

/** A API do Supabase devolve no máximo 1.000 linhas por pedido: leituras maiores vêm em páginas. */
export const TAMANHO_PAGINA_BANCO = 1000;

/**
 * Lê até `limite` linhas em páginas de 1.000. `pagina(de, ate)` monta a consulta com `.range(de, ate)` e uma ordem
 * fixa (com desempate pelo id), para nenhuma linha se repetir nem sumir entre as páginas.
 */
export async function lerEmPaginas<T>(
  pagina: (de: number, ate: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  limite: number,
): Promise<T[]> {
  const saida: T[] = [];
  for (let de = 0; de < limite; de += TAMANHO_PAGINA_BANCO) {
    const ate = Math.min(de + TAMANHO_PAGINA_BANCO, limite) - 1;
    const { data, error } = await pagina(de, ate);
    if (error) throw new Error(error.message);
    const linhas = (data ?? []) as T[];
    saida.push(...linhas);
    if (linhas.length < ate - de + 1) break;
  }
  return saida;
}
