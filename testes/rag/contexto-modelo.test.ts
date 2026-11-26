// O que o app envia ao modelo e a comparação com a base cheia e vazia (Sprint 23, atualizado na Sprint 24: o RAG
// passou a levar o conhecimento recuperado). SIMULAÇÃO: as chamadas são capturadas (endereço e corpo completos) e
// respondidas com um JSON fixo (apoio.ts). Prova o que o código envia, não a qualidade de um modelo real.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { PROCEDIMENTOS, acionar, cadastrar, chamadasGemini, comoDemonstracao, contemProcedimento, conversar, ligarIaCapturada, sintetico, usuario, zerarMemoria } from "./apoio.ts";

const [TELA_BRANCA] = PROCEDIMENTOS;
const servidor = usuario("servidor");
const MENSAGEM = "O SIMLAM fica com tela branca quando abro o processo";
const RESPOSTA_DO_MODELO = { intencao: "sistemas", servico: "simlam", assunto: "Tela branca no SIMLAM", resposta: "Entendi o problema.", tipo: "erro", entendimento: "O SIMLAM fica com tela branca ao abrir o processo." };

/** Conversa até o resumo (procedimento oferecido, "não resolveu", resumo com o "Entendi assim" da IA). */
async function ateOResumo() {
  const r = await conversar(servidor, MENSAGEM);
  return r.procedimento ? { comProcedimento: r, resumo: await acionar(servidor, r.conversaId, "procedimento_nao_resolveu") } : { comProcedimento: null, resumo: r };
}

// Ao provedor externo só vai conhecimento sintético, em conta de demonstração (política 1.1).
const BASE = PROCEDIMENTOS.map(sintetico);
beforeEach(() => {
  zerarMemoria();
  comoDemonstracao();
});

const ehAnalise = (c: { corpo: { system_instruction?: string } }) => /Catálogo de serviços:/.test(String(c.corpo.system_instruction));
const ehEntendimento = (c: { corpo: { system_instruction?: string } }) => /Você ajuda o suporte de TI/.test(String(c.corpo.system_instruction));
const ehRag = (c: { corpo: { system_instruction?: string } }) => /STI-ATENDE-INSTRUCOES-INTERNAS/.test(String(c.corpo.system_instruction));

test("Sprint 24: 3 chamadas pelo AI Gateway (classificação, resposta fundamentada, Entendi assim); as 2 antigas com o corpo da v1.18.0", async () => {
  ligarIaCapturada(RESPOSTA_DO_MODELO);
  await cadastrar(BASE);
  const { comProcedimento, resumo } = await ateOResumo();
  assert.ok(comProcedimento, "o procedimento fictício foi recuperado");
  assert.equal(resumo.resumo?.entendimento, RESPOSTA_DO_MODELO.entendimento, "o resumo usou a resposta capturada do modelo");
  assert.equal(chamadasGemini().length, 3);
  for (const c of chamadasGemini()) {
    assert.match(c.url, /generativelanguage\.googleapis\.com\/v1\/interactions/);
    assert.deepEqual(Object.keys(c.corpo).sort(), ["input", "model", "response_format", "store", "system_instruction"], "mesmos campos da v1.18.0");
    assert.equal(c.corpo.store, false);
  }
  const analise = chamadasGemini().find(ehAnalise);
  const entendimento = chamadasGemini().find(ehEntendimento);
  assert.equal(analise?.corpo.input, MENSAGEM, "sem dado pessoal na mensagem, a entrada é a mesma da v1.18.0");
  assert.equal(entendimento?.corpo.input, `Sistema: SIMLAM\nRelato: ${MENSAGEM}`);
  assert.ok(chamadasGemini().some(ehRag));
});

test("RAG: os trechos recuperados (passos e fonte) entram no contexto enviado ao modelo", async () => {
  ligarIaCapturada(RESPOSTA_DO_MODELO);
  await cadastrar(BASE);
  await ateOResumo();
  assert.ok(chamadasGemini().some((c) => contemProcedimento(c.texto, TELA_BRANCA)), "nenhuma chamada ao modelo levou o procedimento recuperado");
  const rag = chamadasGemini().find(ehRag);
  assert.match(String(rag?.corpo.input), /<conhecimento_recuperado>[\s\S]*POP FICTÍCIO 101[\s\S]*Versão: 1[\s\S]*<\/conhecimento_recuperado>/);
});

/** A mesma conversa, até o resumo, com a base cheia e com a base vazia: o que o usuário vê e o que vai ao modelo. */
async function compararCheiaVazia() {
  ligarIaCapturada(RESPOSTA_DO_MODELO);
  await cadastrar(BASE);
  const cheia = await ateOResumo();
  const chamadasCheia = [...chamadasGemini()];
  zerarMemoria();
  ligarIaCapturada(RESPOSTA_DO_MODELO);
  const vazia = await ateOResumo();
  return { cheia, vazia, chamadasCheia, chamadasVazia: [...chamadasGemini()] };
}

test("base cheia x base vazia: com a base, o contexto enviado ao modelo muda (conhecimento incluído); até a v1.18.0 era idêntico", async () => {
  const { cheia, vazia, chamadasCheia, chamadasVazia } = await compararCheiaVazia();
  assert.equal(cheia.comProcedimento?.procedimento?.fonte, TELA_BRANCA.fonte, "com a base: procedimento oficial antes do resumo");
  assert.equal(vazia.comProcedimento, null, "sem a base: nenhum procedimento");
  assert.equal(vazia.resumo.estado, "confirmando", "sem a base: resumo do chamado direto");
  assert.equal(vazia.resumo.tipoResposta, "ausencia_conhecimento");
  assert.notDeepEqual(chamadasCheia.map((c) => c.texto), chamadasVazia.map((c) => c.texto));
  assert.equal(chamadasCheia.filter(ehRag).length, 1, "com a base: a resposta fundamentada recebe o conhecimento");
  assert.equal(chamadasVazia.filter(ehRag).length, 0, "sem a base: não há resposta fundamentada");
  // As chamadas que não dependem da base continuam iguais (Sprint 23: evidência de que a v1.18.0 não usava a base).
  assert.deepEqual(chamadasCheia.filter(ehAnalise).map((c) => c.texto), chamadasVazia.filter(ehAnalise).map((c) => c.texto));
});

test("RAG desligado (RAG_GERACAO=desligado): procedimento literal, sem resposta fundamentada; guardrails seguem ativos", async () => {
  process.env.RAG_GERACAO = "desligado";
  try {
    ligarIaCapturada(RESPOSTA_DO_MODELO);
    await cadastrar(BASE);
    const r = await conversar(servidor, `${MENSAGEM}. Meu CPF é 529.982.247-25`);
    assert.equal(r.tipoResposta, "procedimento_literal");
    assert.equal(r.procedimento?.fonte, TELA_BRANCA.fonte);
    assert.equal(chamadasGemini().filter(ehRag).length, 0);
    assert.ok(chamadasGemini().every((c) => !c.texto.includes("529.982.247-25")), "mascaramento continua valendo");
  } finally {
    delete process.env.RAG_GERACAO;
  }
});
