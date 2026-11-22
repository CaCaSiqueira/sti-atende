import "server-only";
import { GoogleGenAI } from "@google/genai";
import { modeloIA, TEMPO_LIMITE_IA_MS } from "../ia";
import { instrucoesPerguntaIa, perguntaDaIa, schemaPerguntaIa, type ContextoPergunta, type PerguntaEstruturada } from "./pergunta";

/**
 * A IA só preenche o formulário da pergunta (saída estruturada com as listas permitidas). Sem chave, com erro,
 * resposta fora do formato ou mais de 8 s: devolve null e as regras locais assumem.
 */
export async function interpretarComIa(pergunta: string, ctx: ContextoPergunta): Promise<PerguntaEstruturada | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  try {
    const ai = new GoogleGenAI({ apiKey });
    const interacao = await ai.interactions.create(
      {
        model: modeloIA(),
        system_instruction: instrucoesPerguntaIa(ctx),
        input: pergunta,
        response_format: { type: "text", mime_type: "application/json", schema: schemaPerguntaIa(ctx) },
        store: false,
      },
      { timeout_ms: TEMPO_LIMITE_IA_MS, retries: { strategy: "none" } },
    );
    return perguntaDaIa(JSON.parse(interacao.output_text ?? ""));
  } catch (e) {
    console.error("[pergunta] IA indisponível ou fora do formato, usando regras:", e instanceof Error ? e.message : e);
    return null;
  }
}
