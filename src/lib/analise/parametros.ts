import "server-only";
import { z } from "zod";
import { obterSupabase } from "../supabase";
import { PARAMETROS_PADRAO, type Parametros } from "./indicadores";

/**
 * Parâmetros das regras (tabela parametros): recorrência e abandono. Sem banco ou sem a linha, valem os padrões
 * documentados (3 chamados em 30 dias; 24 horas). A edição pela STI entra junto com a tela.
 */

const Recorrencia = z.object({ minimo: z.number().int().min(2).max(100), dias: z.number().int().min(1).max(365) });
const Abandono = z.object({ horas: z.number().int().min(1).max(720) });

export async function carregarParametros(): Promise<Parametros> {
  const db = obterSupabase();
  if (!db) return PARAMETROS_PADRAO;
  const { data, error } = await db.from("parametros").select("chave, valor").in("chave", ["recorrencia", "abandono"]);
  if (error) {
    console.error(`[parametros] usando os padrões: ${error.message}`);
    return PARAMETROS_PADRAO;
  }
  const valor = (chave: string) => (data as { chave: string; valor: unknown }[]).find((l) => l.chave === chave)?.valor;
  const rec = Recorrencia.safeParse(valor("recorrencia"));
  const ab = Abandono.safeParse(valor("abandono"));
  return {
    recorrenciaMinimo: rec.success ? rec.data.minimo : PARAMETROS_PADRAO.recorrenciaMinimo,
    recorrenciaDias: rec.success ? rec.data.dias : PARAMETROS_PADRAO.recorrenciaDias,
    abandonoHoras: ab.success ? ab.data.horas : PARAMETROS_PADRAO.abandonoHoras,
  };
}
