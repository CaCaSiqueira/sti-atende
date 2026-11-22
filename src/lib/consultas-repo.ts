import "server-only";
import type { ConsultaAnalise } from "./analise/agente";
import { lerEmPaginas, obterSupabase } from "./supabase";

/**
 * Registro das perguntas da Inteligência de Chamados (tabela consultas_inteligencia): quem, quando, como o sistema
 * entendeu e o resultado. NUNCA o texto da pergunta. No modo demonstração fica em memória.
 */
export interface RegistroConsulta {
  usuarioId: string | null;
  origem: "ia" | "regras";
  resultado: "respondida" | "nao_entendida" | "fora_do_escopo" | "falha";
  interpretacao: Record<string, unknown>;
  duracaoMs: number;
}

const escopo = globalThis as typeof globalThis & { __stiAtendeConsultas?: (RegistroConsulta & { criadoEm: string })[] };

/** Falha no registro não impede a resposta (fica no log). */
export async function registrarConsulta(r: RegistroConsulta): Promise<void> {
  try {
    const db = obterSupabase();
    if (!db) {
      (escopo.__stiAtendeConsultas ??= []).push({ ...r, criadoEm: new Date().toISOString() });
      return;
    }
    const uuid = r.usuarioId && /^[0-9a-f-]{36}$/i.test(r.usuarioId) ? r.usuarioId : null;
    const { error } = await db.from("consultas_inteligencia").insert({ usuario_id: uuid, origem: r.origem, resultado: r.resultado, interpretacao: r.interpretacao, duracao_ms: Math.max(0, Math.round(r.duracaoMs)) });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error("[consultas] registro da pergunta falhou:", e instanceof Error ? e.message : e);
  }
}

/** Perguntas feitas em [de, ate): origem, resultado e o motivo da reserva (para a aba Assistente IA). */
export async function listarConsultasParaAnalise(de: string, ate: string, limite = 20_000): Promise<ConsultaAnalise[]> {
  const db = obterSupabase();
  const reserva = (i: Record<string, unknown>) => (typeof i.reservaIa === "string" ? i.reservaIa : null);
  if (!db) return (escopo.__stiAtendeConsultas ?? []).filter((c) => c.criadoEm >= de && c.criadoEm < ate).map((c) => ({ origem: c.origem, resultado: c.resultado, reservaIa: reserva(c.interpretacao), criadoEm: c.criadoEm }));
  type Linha = { origem: "ia" | "regras"; resultado: ConsultaAnalise["resultado"]; interpretacao: Record<string, unknown>; criado_em: string };
  const linhas = await lerEmPaginas<Linha>((i, f) => db.from("consultas_inteligencia").select("origem, resultado, interpretacao, criado_em").gte("criado_em", de).lt("criado_em", ate).order("id").range(i, f), limite).catch((e: Error) => {
    throw new Error(`Falha ao ler o registro das perguntas: ${e.message}`);
  });
  return linhas.map((l) => ({ origem: l.origem, resultado: l.resultado, reservaIa: reserva(l.interpretacao ?? {}), criadoEm: l.criado_em }));
}
