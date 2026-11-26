import "server-only";
import type { ChamadaProvedor, RespostaProvedor } from "./tipos";

/**
 * Ollama (modelo LOCAL, de pesos abertos, na infraestrutura da SEMA). `POST {OLLAMA_URL}/api/chat` com
 * `stream: false` e `format` = JSON Schema da resposta. Token opcional (`OLLAMA_TOKEN`), enviado no cabeçalho
 * Authorization, para quando o Ollama estiver atrás de um proxy autenticado.
 *
 * O Ollama NUNCA deve ser exposto diretamente à internet: conectividade privada e autenticada
 * (docs/OLLAMA_INSTALACAO.md §6). Na Sprint 24 só há teste de contrato contra servidor simulado: isso prova o
 * formato da conversa, NÃO a qualidade nem o desempenho de um modelo real.
 */

export class ErroOllama extends Error {
  readonly status?: number;
  constructor(mensagem: string, status?: number) {
    super(mensagem);
    this.name = "ErroOllama";
    this.status = status;
  }
}

export async function chamarOllama(c: ChamadaProvedor, env: Record<string, string | undefined> = process.env): Promise<RespostaProvedor> {
  const base = (env.OLLAMA_URL ?? "").replace(/\/+$/, "");
  if (!base) throw new ErroOllama("OLLAMA_URL não configurado");
  const resposta = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(env.OLLAMA_TOKEN ? { authorization: `Bearer ${env.OLLAMA_TOKEN}` } : {}) },
    body: JSON.stringify({
      model: c.modelo,
      stream: false,
      format: c.esquema,
      options: { temperature: 0 },
      messages: [
        { role: "system", content: c.instrucoes },
        { role: "user", content: c.entrada },
      ],
    }),
    signal: AbortSignal.timeout(c.limiteMs),
  });
  if (!resposta.ok) throw new ErroOllama(`Ollama respondeu ${resposta.status}`, resposta.status);
  const corpo = (await resposta.json()) as { message?: { content?: unknown }; prompt_eval_count?: unknown; eval_count?: unknown };
  if (typeof corpo.message?.content !== "string") throw new ErroOllama("Resposta do Ollama sem message.content");
  return {
    texto: corpo.message.content,
    tokensEntrada: typeof corpo.prompt_eval_count === "number" ? corpo.prompt_eval_count : undefined,
    tokensSaida: typeof corpo.eval_count === "number" ? corpo.eval_count : undefined,
  };
}
