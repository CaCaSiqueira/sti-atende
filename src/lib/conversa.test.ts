import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO_PADRAO, montarEsclarecimento, resumoServico, type Servico } from "./catalogo.ts";
import {
  CONTEXTO_INICIAL,
  acaoOferecida,
  etapaParaDecisao,
  pedeConsultaDeChamados,
  respostaDeEscolha,
  rpNaMensagem,
  type ContextoConversa,
} from "./conversa.ts";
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

/** Etapa com o catálogo, como no atendimento: serviço identificado (ou não) → decisão → pergunta. */
const etapaCatalogo = (servico: Servico | null, perfil: "externo" | "servidor" | "sti", frase = "o sistema está dando erro") => {
  const c = servico ? { intencao: servico.intencao, setor: servico.setor, prioridade: servico.prioridade } : classificar(frase);
  const acao = decidirAcao({ ...c, servico: resumoServico(CATALOGO_PADRAO, servico, perfil) }, perfil);
  return etapaParaDecisao(acao, { ...c, assunto: frase, resposta: null, fonte: "regras", servico }, frase, montarEsclarecimento(CATALOGO_PADRAO, servico, perfil));
};
const doCatalogo = (sid: string) => CATALOGO_PADRAO.find((s) => s.id === sid)!;

test("sistema não dito: pergunta qual, com botões do catálogo (uma pergunta por vez)", () => {
  const e = etapaCatalogo(null, "externo");
  assert.equal(e.contexto.estado, "aguardando_servico");
  assert.equal(e.contexto.esclarecendo, "sistema");
  assert.ok(e.contexto.acoes.every((a) => a.id === "escolher_servico"));
  assert.deepEqual(e.contexto.acoes.map((a) => a.parametros?.servico), ["car", "siga", "simlam", "sisflora", "outro"]);
  assert.match(e.texto, /Em qual sistema/);
});

test("SIGA sem módulo: pergunta o módulo", () => {
  const e = etapaCatalogo(doCatalogo("siga"), "externo", "não consigo entrar no SIGA");
  assert.equal(e.contexto.esclarecendo, "siga");
  assert.equal(e.contexto.acoes.length, 6);
  assert.equal(e.texto, "Em qual módulo do SIGA?");
});

test("escolha só vale entre as opções oferecidas", () => {
  const e = etapaCatalogo(null, "externo");
  assert.ok(acaoOferecida(e.contexto, "escolher_servico", "simlam"));
  assert.equal(acaoOferecida(e.contexto, "escolher_servico", "sigpas"), null, "SIGPAS não é opção para o usuário externo");
  assert.equal(acaoOferecida(e.contexto, "escolher_servico", undefined), null);
});

test("resposta escrita à pergunta: nome do botão, módulo, erro de digitação, 'outro' e 'não sei'", () => {
  const sistema = etapaCatalogo(null, "externo").contexto;
  assert.deepEqual(respostaDeEscolha(sistema, "SIGA", CATALOGO_PADRAO), { servico: "siga" });
  assert.deepEqual(respostaDeEscolha(sistema, "é no sisflroa", CATALOGO_PADRAO), { servico: "sisflora" });
  assert.deepEqual(respostaDeEscolha(sistema, "licenciamento", CATALOGO_PADRAO), { servico: "siga-licenciamento" }, "módulo do sistema oferecido");
  assert.deepEqual(respostaDeEscolha(sistema, "outro", CATALOGO_PADRAO), { servico: "outro" });
  const modulo = etapaCatalogo(doCatalogo("siga"), "externo", "não consigo entrar no SIGA").contexto;
  assert.deepEqual(respostaDeEscolha(modulo, "Hídrico", CATALOGO_PADRAO), { servico: "siga-hidrico" });
  assert.deepEqual(respostaDeEscolha(modulo, "não sei", CATALOGO_PADRAO), { servico: "siga" });
});

test("durante a pergunta: outro assunto é assunto novo; resposta vaga pergunta de novo", () => {
  const sistema = etapaCatalogo(null, "servidor").contexto;
  assert.equal(respostaDeEscolha(sistema, "esquece, minha impressora não imprime", CATALOGO_PADRAO), null);
  assert.equal(respostaDeEscolha(sistema, "hmm", CATALOGO_PADRAO), "repetir");
  assert.equal(respostaDeEscolha(sistema, "preciso de ajuda com uma coisa que aconteceu ontem no setor de protocolo", CATALOGO_PADRAO), null);
  assert.equal(respostaDeEscolha(CONTEXTO_INICIAL, "SIGA", CATALOGO_PADRAO), null, "sem pergunta em aberto, não é escolha");
});

test("CAR: só os botões que a STI deixou ligados no catálogo", () => {
  const soAnalista = { ...doCatalogo("car"), acoes: ["falar_com_analista_car" as const] };
  const e = etapaCatalogo(soAnalista, "externo", "Erro no CAR");
  assert.deepEqual(e.contexto.acoes.map((a) => a.id), ["falar_com_analista_car"]);
  assert.equal(e.aviso, null, "sem o botão de sincronizar, sem o aviso de 24h");
});
