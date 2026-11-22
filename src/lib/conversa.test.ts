import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTEXTO_INICIAL, acaoOferecida, etapaParaDecisao, pedeConsultaDeChamados, rpNaMensagem, type ContextoConversa } from "./conversa.ts";
import { decidirAcao } from "./orquestracao.ts";
import { classificar } from "./roteamento.ts";

const etapa = (frase: string, perfil: "externo" | "servidor" | "sti") => {
  const c = classificar(frase);
  return etapaParaDecisao(decidirAcao(c, perfil), { ...c, assunto: frase, resposta: null, fonte: "regras" }, frase);
};

test("CAR: oferece só as ações reais do POP, com o aviso de 24h", () => {
  const e = etapa("Erro no CAR", "externo");
  assert.equal(e.contexto.estado, "pop_car");
  assert.deepEqual(e.contexto.acoes.map((a) => a.id), ["solicitar_sincronizacao_car", "falar_com_analista_car"]);
  assert.match(e.aviso ?? "", /24 horas/);
});

test("hardware de usuário interno: pede o RP como campo pendente e só oferece 'Abrir chamado' com RP", () => {
  const e = etapa("Meu computador não liga", "servidor");
  assert.equal(e.contexto.estado, "aguardando_rp");
  assert.deepEqual(e.pendentes.map((p) => p.campo), ["rp"]);
  assert.deepEqual(e.contexto.acoes, [{ id: "informar_rp", rotulo: "Abrir chamado", requer: "rp" }]);
});

test("cidadão com equipamento próprio: orientação e respostas prontas, sem ação de chamado", () => {
  const e = etapa("Meu computador não liga", "externo");
  assert.equal(e.contexto.estado, "orientado");
  assert.ok(e.contexto.acoes.every((a) => a.id === "responder"));
  assert.match(e.texto, /não são atendidos pela SEMA/);
});

test("sistemas: chamado aberto pelo servidor; a etapa só oferece consultar os chamados", () => {
  const e = etapa("SISFLORA não funciona", "externo");
  assert.equal(e.contexto.estado, "concluido");
  assert.deepEqual(e.contexto.acoes.map((a) => a.id), ["consultar_chamados"]);
});

test("RP escrito como mensagem responde a pergunta pendente (não pergunta de novo)", () => {
  const aguardando: ContextoConversa = { ...CONTEXTO_INICIAL, estado: "aguardando_rp" };
  for (const [msg, rp] of [["245871", "245871"], ["o RP é 245871", "245871"], ["RP: 0012", "0012"], ["patrimônio 998877.", "998877"]] as const) {
    assert.equal(rpNaMensagem(aguardando, msg), rp, msg);
  }
});

test("troca de assunto: texto que não é RP não é tratado como resposta", () => {
  const aguardando: ContextoConversa = { ...CONTEXTO_INICIAL, estado: "aguardando_rp" };
  assert.equal(rpNaMensagem(aguardando, "esquece, o SIGA também travou"), null);
  assert.equal(rpNaMensagem(aguardando, "RP12A"), null);
  assert.equal(rpNaMensagem({ ...CONTEXTO_INICIAL, estado: "livre" }, "245871"), null, "fora da pergunta, número é mensagem comum");
});

test("só executa ação oferecida na última resposta", () => {
  const e = etapa("Erro no CAR", "externo");
  assert.ok(acaoOferecida(e.contexto, "solicitar_sincronizacao_car"));
  assert.equal(acaoOferecida(e.contexto, "informar_rp"), null);
  assert.equal(acaoOferecida(CONTEXTO_INICIAL, "falar_com_analista_car"), null);
});

test("reconhece pedido de consulta dos chamados", () => {
  assert.equal(pedeConsultaDeChamados("quero ver meus chamados"), true);
  assert.equal(pedeConsultaDeChamados("qual o status do meu chamado?"), true);
  assert.equal(pedeConsultaDeChamados("Meu computador não liga"), false);
});
