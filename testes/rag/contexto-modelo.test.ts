// Auditoria do RAG (Sprint 23): o que o app envia ao Gemini e a comparação com a base cheia e vazia.
// As chamadas ao Gemini são capturadas (endereço e corpo completos) e respondidas com um JSON fixo (apoio.ts).
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { PROCEDIMENTOS, acionar, cadastrar, chamadasGemini, contemProcedimento, conversar, ligarIaCapturada, usuario, zerarMemoria } from "./apoio.ts";

const [TELA_BRANCA] = PROCEDIMENTOS;
const servidor = usuario("servidor");
const MENSAGEM = "O SIMLAM fica com tela branca quando abro o processo";
const RESPOSTA_DO_MODELO = { intencao: "sistemas", servico: "simlam", assunto: "Tela branca no SIMLAM", resposta: "Entendi o problema.", tipo: "erro", entendimento: "O SIMLAM fica com tela branca ao abrir o processo." };

/** Conversa até o resumo (procedimento oferecido, "não resolveu", resumo com o "Entendi assim" da IA). */
async function ateOResumo() {
  const r = await conversar(servidor, MENSAGEM);
  return r.procedimento ? { comProcedimento: r, resumo: await acionar(servidor, r.conversaId, "procedimento_nao_resolveu") } : { comProcedimento: null, resumo: r };
}

beforeEach(() => zerarMemoria());

test("estado atual: o app faz 2 chamadas ao Gemini, com instruções, catálogo e o texto do usuário", async () => {
  ligarIaCapturada(RESPOSTA_DO_MODELO);
  await cadastrar();
  const { comProcedimento, resumo } = await ateOResumo();
  assert.ok(comProcedimento, "o procedimento fictício foi recuperado");
  assert.equal(resumo.resumo?.entendimento, RESPOSTA_DO_MODELO.entendimento, "o resumo usou a resposta capturada do modelo");
  const [analise, entendimento] = chamadasGemini();
  assert.equal(chamadasGemini().length, 2);
  for (const c of chamadasGemini()) {
    assert.match(c.url, /generativelanguage\.googleapis\.com\/v1\/interactions/);
    assert.deepEqual(Object.keys(c.corpo).sort(), ["input", "model", "response_format", "store", "system_instruction"]);
    assert.equal(c.corpo.store, false);
  }
  assert.equal(analise.corpo.input, MENSAGEM);
  assert.match(String(analise.corpo.system_instruction), /Catálogo de serviços:/);
  assert.equal(entendimento.corpo.input, `Sistema: SIMLAM\nRelato: ${MENSAGEM}`);
});

test(
  "RAG: os trechos recuperados (passos e fonte) entram no contexto enviado ao Gemini",
  { todo: "REQUISITO AUSENTE (Sprint 24): o procedimento é mostrado ao usuário, mas nunca é enviado ao modelo" },
  async () => {
    ligarIaCapturada(RESPOSTA_DO_MODELO);
    await cadastrar();
    await ateOResumo();
    assert.ok(chamadasGemini().some((c) => contemProcedimento(c.texto, TELA_BRANCA)), "nenhuma chamada ao Gemini levou o procedimento recuperado");
  },
);

/** A mesma conversa, até o resumo, com a base cheia e com a base vazia: o que o usuário vê e o que vai ao modelo. */
async function compararCheiaVazia() {
  ligarIaCapturada(RESPOSTA_DO_MODELO);
  await cadastrar();
  const cheia = await ateOResumo();
  const contextoCheia = chamadasGemini().map((c) => c.texto);
  zerarMemoria();
  ligarIaCapturada(RESPOSTA_DO_MODELO);
  const vazia = await ateOResumo();
  return { cheia, vazia, contextoCheia, contextoVazia: chamadasGemini().map((c) => c.texto) };
}

test("comparação base cheia x base vazia: para o usuário muda (procedimento x resumo direto), para o Gemini o contexto é idêntico", async () => {
  const { cheia, vazia, contextoCheia, contextoVazia } = await compararCheiaVazia();
  assert.equal(cheia.comProcedimento?.procedimento?.fonte, TELA_BRANCA.fonte, "com a base: procedimento oficial antes do resumo");
  assert.equal(vazia.comProcedimento, null, "sem a base: nenhum procedimento");
  assert.equal(vazia.resumo.estado, "confirmando", "sem a base: resumo do chamado direto");
  assert.equal(contextoCheia.length, 2);
  assert.deepEqual(contextoCheia, contextoVazia, "o que vai ao modelo não depende da base de conhecimento");
});

test(
  "RAG habilitado x desabilitado: com a base, o contexto enviado ao modelo muda (conhecimento incluído)",
  { todo: "REQUISITO AUSENTE (Sprint 24): a base não influencia o que o modelo recebe" },
  async () => {
    const { contextoCheia, contextoVazia } = await compararCheiaVazia();
    assert.notDeepEqual(contextoCheia, contextoVazia);
  },
);
