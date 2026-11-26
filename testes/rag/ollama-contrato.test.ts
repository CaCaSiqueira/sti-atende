// Teste de CONTRATO do adaptador Ollama (Sprint 24) contra um servidor SIMULADO (node:http, nesta máquina).
// Prova o formato da conversa (endereço, corpo, cabeçalho, resposta) e a política. NÃO prova a qualidade nem o
// desempenho de um modelo real: isso depende do teste com Ollama de verdade (Sprint 25, máquina da SEMA).
import { after, afterEach, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Procedimento } from "../../src/lib/conhecimento.ts";
import { eventosEmMemoria } from "../../src/lib/ia/eventos.ts";
import { cadastrar, chamadasGemini, conversar, desligarIa, ligarIaCapturada, usuario, zerarMemoria } from "./apoio.ts";

interface Pedido {
  url: string;
  metodo: string;
  cabecalhos: IncomingHttpHeaders;
  corpo: { model?: string; stream?: boolean; format?: { properties?: Record<string, unknown> }; messages?: { role: string; content: string }[]; options?: unknown };
}
let servidor: Server;
let pedidos: Pedido[] = [];
let status = 200;
let conteudo: Record<string, unknown> = {};

before(async () => {
  servidor = createServer((req, res) => {
    let corpo = "";
    req.on("data", (c) => (corpo += c));
    req.on("end", () => {
      pedidos.push({ url: req.url ?? "", metodo: req.method ?? "", cabecalhos: req.headers, corpo: JSON.parse(corpo || "{}") });
      res.writeHead(status, { "content-type": "application/json" });
      res.end(status === 200 ? JSON.stringify({ model: "modelo-simulado", message: { role: "assistant", content: JSON.stringify(conteudo) }, done: true, prompt_eval_count: 321, eval_count: 45 }) : '{"error":"simulado"}');
    });
  });
  await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
});
after(() => servidor.close());

const ERR_FIC: Omit<Procedimento, "id"> = {
  servicoId: "simlam",
  titulo: "Erro ERR-FIC-4821 ao assinar documento no SIMLAM (fictício)",
  gatilhos: ["ERR-FIC-4821"],
  passos: ["Aguarde 15 minutos: o serviço fictício de assinatura reinicia sozinho."],
  fonte: "POP FICTÍCIO 4821",
  publico: ["sti"], // restrito à STI: nunca vai a provedor externo, mas pode ir ao modelo local
  ativo: true,
  tipo: "pop",
};
const MENSAGEM = "No SIMLAM aparece o erro ERR-FIC-4821 ao assinar. Meu CPF é 529.982.247-25";
const VARIAVEIS = ["IA_PROVEDOR", "OLLAMA_URL", "OLLAMA_MODELO", "OLLAMA_TOKEN", "IA_AMBIENTE", "IA_OLLAMA_PRODUCAO_AUTORIZADO"];

beforeEach(() => {
  zerarMemoria();
  pedidos = [];
  status = 200;
  conteudo = {
    intencao: "sistemas",
    servico: "simlam",
    assunto: "Erro ao assinar",
    resposta: "ok",
    tipo: "erro",
    entendimento: "Erro ERR-FIC-4821 ao assinar.",
    explicacao: "O erro ERR-FIC-4821 ao assinar documento no SIMLAM tem procedimento oficial: o serviço fictício de assinatura reinicia sozinho em 15 minutos.",
    fontes: ["F1"],
    suficiente: true,
  };
  ligarIaCapturada({}); // captura qualquer chamada ao Gemini: o teste prova que NENHUMA acontece
  process.env.IA_PROVEDOR = "ollama";
  process.env.OLLAMA_URL = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  process.env.OLLAMA_MODELO = "modelo-simulado";
  process.env.OLLAMA_TOKEN = "token-ficticio-de-teste";
});
afterEach(() => {
  for (const v of VARIAVEIS) delete process.env[v];
  desligarIa();
});

test("contrato: POST /api/chat, stream false, format = esquema, mensagens system e user, token no cabeçalho", async () => {
  await cadastrar([ERR_FIC]);
  const r = await conversar(usuario("sti"), MENSAGEM);
  assert.ok(pedidos.length >= 2, `pedidos ao Ollama: ${pedidos.length}`);
  for (const p of pedidos) {
    assert.equal(p.metodo, "POST");
    assert.equal(p.url, "/api/chat");
    assert.equal(p.corpo.stream, false);
    assert.equal(p.corpo.model, "modelo-simulado");
    assert.equal(typeof p.corpo.format, "object");
    assert.deepEqual(p.corpo.messages?.map((m) => m.role), ["system", "user"]);
    assert.equal(p.cabecalhos.authorization, "Bearer token-ficticio-de-teste");
    assert.ok(!p.corpo.messages?.[1].content.includes("529.982.247-25"), "mascarado também para o modelo local");
  }
  assert.equal(chamadasGemini().length, 0, "nenhuma chamada ao Gemini");
  // Conteúdo restrito à STI pode ir ao modelo LOCAL (nunca ao externo): a resposta fundamentada usou o Ollama.
  const rag = pedidos.find((p) => p.corpo.format?.properties && "explicacao" in p.corpo.format.properties);
  assert.ok(rag, "a resposta fundamentada foi pedida ao modelo local");
  assert.match(rag.corpo.messages?.[1].content ?? "", /ERR-FIC-4821/);
  assert.equal(r.tipoResposta, "fundamentada");
});

test("Ollama fora do ar (500): reserva local, sem trocar para o Gemini", async () => {
  status = 500;
  await cadastrar([ERR_FIC]);
  const r = await conversar(usuario("sti"), MENSAGEM);
  assert.ok(pedidos.length >= 1);
  assert.equal(chamadasGemini().length, 0, "sem fallback para provedor externo");
  assert.equal(r.tipoResposta, "modelo_indisponivel");
  assert.equal(r.procedimento?.fonte, ERR_FIC.fonte, "procedimento literal");
  assert.ok(eventosEmMemoria().some((e) => e.regra === "OPE-INDISP" && e.provedor === "ollama"));
});

test("produção sem autorização expressa do modelo local: nenhuma chamada ao Ollama", async () => {
  process.env.IA_AMBIENTE = "producao";
  await cadastrar([ERR_FIC]);
  await conversar(usuario("sti"), MENSAGEM);
  assert.equal(pedidos.length, 0);
  assert.ok(eventosEmMemoria().some((e) => e.regra === "OPE-PROVEDOR" && e.motivo === "local_nao_autorizado_em_producao"));
  process.env.IA_OLLAMA_PRODUCAO_AUTORIZADO = "sim";
  await conversar(usuario("sti"), MENSAGEM);
  assert.ok(pedidos.length >= 1, "com a autorização expressa, chama");
});
