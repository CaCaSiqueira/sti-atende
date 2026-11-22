import { test } from "node:test";
import assert from "node:assert/strict";
import { descricaoDoChamado, entendimentoPorRegras, extrairMensagemErro, mensagemEstaNoTexto, tipoPorRegras, type ChamadoPreparado } from "./chamado-preparado.ts";

test("mensagem de erro: só o que o usuário escreveu, entre aspas ou depois de 'erro:'", () => {
  assert.equal(extrairMensagemErro('o SIGA mostra "Usuário bloqueado" quando entro'), "Usuário bloqueado");
  assert.equal(extrairMensagemErro("aparece “Sessão expirada” na tela"), "Sessão expirada");
  assert.equal(extrairMensagemErro("dá erro: falha ao gravar o processo."), "falha ao gravar o processo");
  assert.equal(extrairMensagemErro("não consigo entrar no SIGA"), null);
});

test("a mensagem de erro indicada pela IA só vale se estiver no texto do usuário", () => {
  assert.equal(mensagemEstaNoTexto("usuario bloqueado", "aparece Usuário Bloqueado!"), true);
  assert.equal(mensagemEstaNoTexto("senha expirada", "aparece usuário bloqueado"), false, "inventada");
});

test("tipo do problema pelas palavras (reserva da IA); equipamento e rede vêm da intenção", () => {
  assert.equal(tipoPorRegras("não consigo entrar, diz senha inválida", "sistemas"), "acesso");
  assert.equal(tipoPorRegras("o sistema está muito lento", "sistemas"), "lentidao");
  assert.equal(tipoPorRegras("o SIMLAM está fora do ar", "sistemas"), "indisponivel");
  assert.equal(tipoPorRegras("como faço para emitir a guia?", "sistemas"), "duvida");
  assert.equal(tipoPorRegras("dá erro ao salvar", "sistemas"), "erro");
  assert.equal(tipoPorRegras("qualquer coisa", "hardware"), "equipamento");
  assert.equal(tipoPorRegras("qualquer coisa", "infraestrutura"), "rede");
  assert.equal(tipoPorRegras("O SISFLORA mostra guia não emitida", "sistemas", "guia não emitida"), "erro", "com mensagem de erro e sem outra pista: erro");
  assert.equal(tipoPorRegras("O SISFLORA não abre", "sistemas", "tela branca"), "indisponivel", "a pista do relato vem primeiro");
  assert.equal(tipoPorRegras("o sistema da fazenda", "sistemas"), "outro");
});

test("'Entendi assim' pelas regras não supõe causa", () => {
  assert.equal(entendimentoPorRegras("acesso", "SIGA - Licenciamento", "usuário bloqueado"), "Problema de acesso no SIGA - Licenciamento, com a mensagem “usuário bloqueado”.");
  assert.equal(entendimentoPorRegras("outro", null, null), "Problema relatado.");
});

test("descrição do chamado: relato, erro, entendimento, tentativas e responsável, em partes", () => {
  const p: ChamadoPreparado = {
    assunto: "x",
    sistema: { id: "siga-licenciamento", nome: "SIGA - Licenciamento" },
    descricao: "não consigo entrar\\nacontece desde ontem",
    mensagemErro: "usuário bloqueado",
    entendimento: "Não consegue entrar.",
    tipo: "acesso",
    tentativas: ["procedimento “Desbloqueio” (POP 1): não resolveu"],
    setor: "CSTI",
    equipe: "Equipe do SIGA",
    prioridade: "media",
    prazoHoras: 24,
    rp: null,
  };
  const d = descricaoDoChamado(p);
  for (const trecho of ["Relato do usuário: não consigo entrar", "Mensagem de erro: usuário bloqueado", "Entendimento do atendimento: Não consegue entrar. (tipo: Acesso", "O que já foi tentado: procedimento “Desbloqueio”", "Responsável: CSTI · Equipe do SIGA", "Resumo confirmado pelo usuário"]) {
    assert.ok(d.includes(trecho), trecho);
  }
});
