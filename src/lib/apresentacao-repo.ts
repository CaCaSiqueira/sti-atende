import "server-only";
import { CHAVE_APRESENTACAO, apresentacaoLigada } from "./apresentacao";
import { obterSupabase } from "./supabase";

const VALIDADE_MS = 30_000;
const escopo = globalThis as typeof globalThis & { __stiAtendeApresentacao?: { ligado: boolean; em: number } };

/** O aviso de dados fictícios está ligado? Lê a tabela parametros (cache de 30 s por instância). Na dúvida, não mostra. */
export async function avisoDeApresentacao(): Promise<boolean> {
  const c = escopo.__stiAtendeApresentacao;
  if (c && Date.now() - c.em < VALIDADE_MS) return c.ligado;
  let ligado = false;
  try {
    const db = obterSupabase();
    if (db) {
      const { data, error } = await db.from("parametros").select("valor").eq("chave", CHAVE_APRESENTACAO).maybeSingle();
      if (error) throw new Error(error.message);
      ligado = apresentacaoLigada(data?.valor);
    }
  } catch (e) {
    console.error("[apresentacao] sem aviso:", e instanceof Error ? e.message : e);
  }
  escopo.__stiAtendeApresentacao = { ligado, em: Date.now() };
  return ligado;
}
