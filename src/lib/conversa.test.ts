import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO_PADRAO, montarEsclarecimento, resumoServico, type Servico } from "./catalogo.ts";
import type { ChamadoPreparado } from "./chamado-preparado.ts";
import type { Procedimento } from "./conhecimento.ts";
import {
  CONTEXTO_INICIAL,
  acaoOferecida,
  etapaParaDecisao,
  etapaPerguntaErro,
  etapaProcedimento,
  etapaResumo,
  pedeConsultaDeChamados,
  precisaPerguntarErro,
  respostaDeEscolha,
  respostaDoChamado,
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

test("sistemas: não abre na hora; a decisão passa para o chamado preparado (sem botões ainda)", () => {
  const e = etapa("SISFLORA não funciona", "externo");
  assert.equal(e.contexto.estado, "livre");
  assert.deepEqual(e.contexto.acoes, []);
  assert.equal(e.contexto.protocolo, undefined);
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

// ---------- Chamado preparado (Sprint 16) ----------

const sigaLic: ContextoConversa = {
  ...CONTEXTO_INICIAL,
  intencao: "sistemas",
  servico: { id: "siga-licenciamento", nome: "SIGA - Licenciamento" },
  setor: "CSTI",
  prioridade: "media",
  relato: "não consigo entrar no SIGA licenciamento",
};

const preparado: ChamadoPreparado = {
  assunto: "SIGA - Licenciamento: não consigo entrar",
  sistema: { id: "siga-licenciamento", nome: "SIGA - Licenciamento" },
  descricao: "não consigo entrar no SIGA licenciamento",
  mensagemErro: "usuário bloqueado",
  entendimento: "Problema de acesso no SIGA - Licenciamento.",
  tipo: "acesso",
  tentativas: [],
  setor: "CSTI",
  equipe: null,
  prioridade: "media",
  prazoHoras: 24,
  rp: null,
};

test("sistema: pergunta a mensagem de erro uma vez, só se o usuário ainda não a escreveu", () => {
  assert.equal(precisaPerguntarErro(sigaLic), true);
  assert.equal(precisaPerguntarErro({ ...sigaLic, mensagemErro: "usuário bloqueado" }), false, "já escreveu");
  assert.equal(precisaPerguntarErro({ ...sigaLic, perguntouErro: true }), false, "já perguntou");
  assert.equal(precisaPerguntarErro({ ...sigaLic, intencao: "hardware" }), false, "equipamento não tem essa pergunta");
  const e = etapaPerguntaErro(sigaLic);
  assert.equal(e.contexto.estado, "aguardando_erro");
  assert.deepEqual(e.contexto.acoes.filter((a) => !a.requer).map((a) => a.id), ["sem_mensagem_erro"], "só o botão 'Não aparece mensagem'");
});

test("resposta escrita na pergunta do erro: a mensagem, 'não aparece' ou outro assunto", () => {
  const c = etapaPerguntaErro(sigaLic).contexto;
  assert.deepEqual(respostaDoChamado(c, "“Usuário bloqueado”", CATALOGO_PADRAO), { acao: "informar_mensagem_erro", valores: { mensagemErro: "Usuário bloqueado" } });
  assert.deepEqual(respostaDoChamado(c, "não aparece nada", CATALOGO_PADRAO), { acao: "sem_mensagem_erro" });
  assert.equal(respostaDoChamado(c, "esquece, minha impressora não imprime", CATALOGO_PADRAO), null, "outro serviço: assunto novo");
  assert.equal(respostaDoChamado(c, "quero ver meus chamados", CATALOGO_PADRAO), null);
  assert.equal(respostaDoChamado({ ...c, estado: "livre" }, "usuário bloqueado", CATALOGO_PADRAO), null, "sem etapa em aberto");
});

test("procedimento oficial: mostra passos e fonte; 'resolveu' e 'não resolveu' escritos valem", () => {
  const p: Procedimento = { id: "p1", servicoId: "siga", titulo: "Usuário bloqueado", gatilhos: ["usuario bloqueado"], passos: ["Passo 1"], fonte: "POP CSTI nº 1", publico: ["externo"], ativo: true };
  const e = etapaProcedimento(sigaLic, p);
  assert.equal(e.contexto.estado, "procedimento");
  assert.equal(e.contexto.procedimentoAtual, "p1");
  assert.deepEqual(e.procedimento, { titulo: "Usuário bloqueado", passos: ["Passo 1"], fonte: "POP CSTI nº 1", versao: 1 });
  assert.deepEqual(e.contexto.acoes.map((a) => a.id), ["procedimento_resolveu", "procedimento_nao_resolveu"]);
  assert.deepEqual(respostaDoChamado(e.contexto, "resolveu!", CATALOGO_PADRAO), { acao: "procedimento_resolveu" });
  assert.deepEqual(respostaDoChamado(e.contexto, "não funcionou", CATALOGO_PADRAO), { acao: "procedimento_nao_resolveu" });
});

test("resumo: confirmar, cancelar e acrescentar; o resumo guardado é o que vira chamado", () => {
  const e = etapaResumo(sigaLic, preparado);
  assert.equal(e.contexto.estado, "confirmando");
  assert.deepEqual(e.contexto.preparado, preparado);
  assert.deepEqual(e.contexto.acoes.filter((a) => !a.requer).map((a) => a.id), ["confirmar_chamado", "cancelar_chamado"]);
  assert.deepEqual(respostaDoChamado(e.contexto, "sim, pode abrir", CATALOGO_PADRAO), { acao: "confirmar_chamado" });
  assert.deepEqual(respostaDoChamado(e.contexto, "Cancelar", CATALOGO_PADRAO), { acao: "cancelar_chamado" });
  assert.deepEqual(respostaDoChamado(e.contexto, "acontece desde ontem", CATALOGO_PADRAO), { acao: "complementar_chamado", valores: { texto: "acontece desde ontem" } });
  assert.deepEqual(respostaDoChamado(e.contexto, "também no SIGA Hídrico", CATALOGO_PADRAO), { acao: "complementar_chamado", valores: { texto: "também no SIGA Hídrico" } }, "módulo do mesmo sistema é detalhe, não assunto novo");
  assert.equal(respostaDoChamado(e.contexto, "na verdade é o SIMLAM que travou", CATALOGO_PADRAO), null, "outro sistema: assunto novo");
  assert.ok(acaoOferecida(e.contexto, "complementar_chamado"));
});
