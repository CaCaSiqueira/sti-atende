import { test } from "node:test";
import assert from "node:assert/strict";
import { decidirAcao, orientacaoExterno } from "./orquestracao.ts";
import { classificar } from "./roteamento.ts";

const acao = (frase: string, perfil: "externo" | "servidor" | "sti" | null) => decidirAcao(classificar(frase), perfil);

test("erro no CAR: oferece o POP, para qualquer perfil, sem abrir chamado sozinho", () => {
  for (const perfil of ["externo", "servidor", "sti"] as const) assert.equal(acao("Erro no CAR", perfil).tipo, "pop_car", perfil);
});

test("hardware: usuário interno e STI precisam informar o RP", () => {
  assert.equal(acao("Meu computador não liga", "servidor").tipo, "pedir_rp");
  assert.equal(acao("Meu computador não liga", "sti").tipo, "pedir_rp");
});

test("equipamento e internet do cidadão: orienta e NÃO abre chamado", () => {
  assert.equal(acao("Meu computador não liga", "externo").tipo, "orientar_externo");
  assert.equal(acao("minha impressora não imprime", "externo").tipo, "orientar_externo");
  assert.equal(acao("estou sem internet em casa", "externo").tipo, "orientar_externo");
  assert.equal(acao("meu computador não abre o SIGA", "externo").tipo, "abrir_chamado", "problema no SIGA vai para a CSTI");
  assert.equal(acao("Sem internet no setor", "servidor").tipo, "abrir_chamado", "rede da SEMA continua com a Infraestrutura");
});

test("orientação em linguagem simples, diferente para equipamento e internet", () => {
  assert.match(orientacaoExterno("GATI"), /técnico de sua confiança/);
  assert.match(orientacaoExterno("INFRA"), /operadora/);
  for (const setor of ["GATI", "INFRA"] as const) assert.match(orientacaoExterno(setor), /SIGA, SIMLAM, SISFLORA ou CAR/);
});

test("sistemas, rede e outros: abre o chamado no setor certo, com o prazo do SLA", () => {
  const sisflora = acao("SISFLORA não funciona", "externo");
  assert.deepEqual([sisflora.tipo, sisflora.setor, sisflora.prazoHoras], ["abrir_chamado", "CSTI", 24]);
  const rede = acao("Sem internet no setor", "servidor");
  assert.deepEqual([rede.tipo, rede.setor, rede.prioridade, rede.prazoHoras], ["abrir_chamado", "INFRA", "urgente", 4]);
  assert.equal(acao("Preciso de uma cadeira nova", "servidor").setor, "TRIAGEM");
});

test("a descrição diz o que o sistema faz, em português", () => {
  assert.match(acao("Meu computador não liga", "servidor").descricao, /Pede o RP/);
  assert.match(acao("SISFLORA não funciona", "externo").descricao, /Coordenadoria de Sistemas/);
});
