import "server-only";
import { obterSupabase } from "./supabase";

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
