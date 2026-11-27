// Bloqueio emergencial com FALHA REAL de comunicação com o banco (Sprint 24, revisão de 27/11). INTEGRAÇÃO: o cliente
// Supabase aponta para uma porta local fechada (nada responde). Processo separado: o modo "normal" vale só aqui.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL = "http://127.0.0.1:9";
process.env.SUPABASE_SECRET_KEY = "chave-ficticia-de-teste";
process.env.SUPABASE_PUBLISHABLE_KEY = "chave-ficticia-de-teste";
process.env.GEMINI_API_KEY = "chave-ficticia-de-teste";

test("sem comunicação com o banco: o bloqueio conta como LIGADO e nenhuma chamada de IA sai", async () => {
  const { estadoBloqueio } = await import("../../src/lib/ia/bloqueio.ts");
  const { gerar } = await import("../../src/lib/ia/gateway.ts");
  let chamadas = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = typeof entrada === "string" || entrada instanceof URL ? String(entrada) : entrada.url;
    if (url.includes("googleapis.com")) chamadas++;
    return original(entrada, init);
  };
  try {
    const estado = await estadoBloqueio();
    assert.equal(estado.ativo, true);
    assert.equal(estado.origem, "falha_leitura");
    const r = await gerar({
      tarefa: "classificar_mensagem",
      instrucoes: "x",
      entrada: "O SIMLAM fica com tela branca",
      esquema: { type: "object" },
      validar: (b) => b,
      contexto: { usuarioId: null, perfil: "servidor", conversaId: null, classificacao: "interna" },
    });
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.motivo, "bloqueio_emergencial");
    assert.equal(chamadas, 0);
  } finally {
    globalThis.fetch = original;
  }
});
