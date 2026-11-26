import "server-only";
import { GoogleGenAI } from "@google/genai";
import type { ChamadaProvedor, RespostaProvedor } from "./tipos";

/**
 * Gemini (Google, provedor EXTERNO), pela Interactions API. Único arquivo do sistema que importa o SDK do Google
 * (um teste confere). O corpo enviado é o mesmo da v1.18.0: modelo, instruções, entrada, formato e store: false.
 * `store: false` não é garantia de que o fornecedor não retém os dados: isso depende dos termos e do plano
 * (Decisão 4, pendente de validação institucional).
 */

export const MODELO_PADRAO_GEMINI = "gemini-3.5-flash-lite";

export const modeloGemini = (env: Record<string, string | undefined> = process.env) => env.GEMINI_MODEL || MODELO_PADRAO_GEMINI;

export async function chamarGemini(c: ChamadaProvedor): Promise<RespostaProvedor> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const interacao = await ai.interactions.create(
    {
      model: c.modelo,
      system_instruction: c.instrucoes,
      input: c.entrada,
      response_format: { type: "text", mime_type: "application/json", schema: c.esquema },
      store: false,
    },
    { timeout_ms: c.limiteMs, retries: { strategy: "none" } },
  );
  return {
    texto: interacao.output_text ?? "",
    tokensEntrada: interacao.usage?.total_input_tokens,
    tokensSaida: interacao.usage?.total_output_tokens,
  };
}
