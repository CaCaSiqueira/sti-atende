import "server-only";
import { GoogleGenAI } from "@google/genai";
import { ZodError } from "zod";
import { modeloIA, TEMPO_LIMITE_IA_MS } from "../ia";
import { instrucoesPerguntaIa, perguntaDaIa, schemaPerguntaIa, type ContextoPergunta, type PerguntaEstruturada } from "./pergunta";

/**
 * A IA só preenche o formulário da pergunta (saída estruturada com as listas permitidas). Sem chave, com erro,
 * resposta fora do formato ou mais de 8 s: devolve o motivo (sem texto da pergunta) e as regras locais assumem.
 */
export type ResultadoIa = { ok: true; pergunta: PerguntaEstruturada } | { ok: false; motivo: string };

/** Motivo de a IA não ter sido usada, sem nenhum texto da pergunta: código HTTP, campo fora do formato, tempo. */
function motivoDaFalha(e: unknown): string {
  if (e instanceof ZodError) return `formato: ${[...new Set(e.issues.map((i) => i.path.join(".") || "(raiz)"))].slice(0, 5).join(", ")}`;
  if (e instanceof SyntaxError) return "json_invalido";
  const status = (e as { status?: unknown })?.status;
  if (typeof status === "number") return `http_${status}`;
  const nome = e instanceof Error ? e.name : "erro";
  return /timeout|abort/i.test(nome) || /timed? ?out/i.test(e instanceof Error ? e.message : "") ? "tempo" : `erro: ${nome}`.slice(0, 60);
}

export async function interpretarComIa(pergunta: string, ctx: ContextoPergunta): Promise<ResultadoIa> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, motivo: "sem_chave" };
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
    return { ok: true, pergunta: perguntaDaIa(JSON.parse(interacao.output_text ?? "")) };
  } catch (e) {
    const motivo = motivoDaFalha(e);
    console.error("[pergunta] IA não usada, valem as regras:", motivo);
    return { ok: false, motivo };
  }
}
