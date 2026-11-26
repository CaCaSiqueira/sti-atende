// Administração da segurança da IA e separação dos dados de demonstração (Sprint 24). SIMULAÇÃO em memória.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { listarAtendimentosParaAnalise } from "../../src/lib/atendimentos.ts";
import { auditoriaAdminEmMemoria, limparRegistrosIa, mudarBloqueio, resumoSeguranca } from "../../src/lib/ia/administracao.ts";
import { eventosEmMemoria } from "../../src/lib/ia/eventos.ts";
import { rastrosEmMemoria } from "../../src/lib/ia/rastros.ts";
import { chamadasGemini, conversar, desligarIa, ligarIaCapturada, usuario, zerarMemoria } from "./apoio.ts";

const RESPOSTA = { intencao: "sistemas", servico: "simlam", assunto: "Tela branca", resposta: "ok", tipo: "erro", entendimento: "Tela branca." };
const MENSAGEM = "O SIMLAM fica com tela branca quando abro o processo";
const sti = usuario("sti");
const g = globalThis as { __stiAtendeAuditoriaAdminIa?: unknown[] };

beforeEach(async () => {
  zerarMemoria();
  g.__stiAtendeAuditoriaAdminIa = [];
  delete process.env.IA_CONTAS_DEMONSTRACAO;
  await mudarBloqueio(false, null, sti.id);
  g.__stiAtendeAuditoriaAdminIa = [];
});
afterEach(() => {
  desligarIa();
  delete process.env.IA_CONTAS_DEMONSTRACAO;
});

test("resumo dos eventos (só contagens e campos sem texto) e cada consulta fica na auditoria administrativa", async () => {
  await conversar(usuario("externo"), `${MENSAGEM}. CPF 529.982.247-25, senha: Abc@123`);
  const r = await resumoSeguranca(1, sti.id);
  assert.ok(r.total >= 2);
  assert.ok(r.porCamada.entrada >= 2);
  assert.ok(!JSON.stringify(r).includes("529.982.247-25") && !JSON.stringify(r).includes("Abc@123"));
  assert.deepEqual(auditoriaAdminEmMemoria().map((a) => [a.usuarioId, a.recurso, a.acao]), [[sti.id, "eventos_seguranca", "consultar"]]);
});

test("bloqueio emergencial pela STI: auditado; a IA para na hora; liberar volta a chamar", async () => {
  ligarIaCapturada(RESPOSTA);
  await mudarBloqueio(true, "incidente fictício em análise", sti.id);
  await conversar(usuario("servidor"), MENSAGEM);
  assert.equal(chamadasGemini().length, 0, "bloqueada: nenhuma chamada");
  await mudarBloqueio(false, null, sti.id);
  await conversar(usuario("servidor"), MENSAGEM);
  assert.ok(chamadasGemini().length > 0, "liberada: volta a chamar");
  assert.deepEqual(auditoriaAdminEmMemoria().map((a) => a.acao), ["ligar", "desligar"]);
});

test("limpeza: apaga só o vencido (90 dias) e mantém o recente", async () => {
  await conversar(usuario("externo"), `${MENSAGEM}. CPF 529.982.247-25`);
  const antigo = { ...eventosEmMemoria()[0], em: new Date(Date.now() - 100 * 86_400_000).toISOString() };
  eventosEmMemoria().push(antigo);
  const r = await limparRegistrosIa();
  assert.equal(r.eventos_apagados, 1);
  assert.ok(eventosEmMemoria().length >= 1);
  assert.ok(rastrosEmMemoria().length >= 1, "o rastro recente fica");
});

test("contas de demonstração: atendimento marcado e fora dos indicadores operacionais", async () => {
  process.env.IA_CONTAS_DEMONSTRACAO = "u-ficticio-externo";
  await conversar(usuario("externo"), MENSAGEM); // demonstração
  await conversar(usuario("servidor"), MENSAGEM); // real
  const todos = (globalThis as { __stiAtendeAtendimentos?: { contextoDados: string }[] }).__stiAtendeAtendimentos ?? [];
  assert.deepEqual(todos.map((a) => a.contextoDados).sort(), ["demonstracao", "real"]);
  const operacionais = await listarAtendimentosParaAnalise("2000-01-01", "2100-01-01", 100);
  assert.equal(operacionais.length, 1, "só o atendimento real entra nos indicadores");
});
