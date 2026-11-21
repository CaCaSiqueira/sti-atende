import { test } from "node:test";
import assert from "node:assert/strict";
import { classificar } from "./roteamento.ts";

test("erro no CAR abre o POP de sincronização", () => {
  assert.equal(classificar("Erro no CAR").intencao, "pop_car");
  assert.equal(classificar("problema no Cadastro Ambiental Rural").intencao, "pop_car");
});

test("'car' dentro de outra palavra não dispara o POP", () => {
  assert.notEqual(classificar("não consigo carregar a planilha").intencao, "pop_car");
  assert.notEqual(classificar("meu cartão de ponto").intencao, "pop_car");
});

test("hardware vai para GATI", () => {
  const c = classificar("Meu computador não liga");
  assert.equal(c.setor, "GATI");
  assert.equal(classificar("impressora sem toner").setor, "GATI");
});

test("sistemas vão para CSTI", () => {
  assert.equal(classificar("O SIGPAS travou").setor, "CSTI");
  assert.equal(classificar("esqueci a senha").setor, "CSTI");
});

test("rede vai para Infraestrutura com prioridade urgente", () => {
  const c = classificar("Queda de internet no setor");
  assert.equal(c.setor, "INFRA");
  assert.equal(c.prioridade, "urgente");
});

test("rede tem precedência sobre hardware", () => {
  assert.equal(classificar("computador sem internet").setor, "INFRA");
});

test("ignora acentos e maiúsculas", () => {
  assert.equal(classificar("SEM CONEXÃO").setor, "INFRA");
});

test("desconhecido vai para triagem N1", () => {
  const c = classificar("preciso de uma cadeira nova");
  assert.equal(c.intencao, "desconhecido");
  assert.equal(c.setor, "TRIAGEM");
});

test("sistemas do público externo vão para a CSTI (exemplos do teste da Sprint 10)", () => {
  for (const frase of [
    "SISFLORA não funciona",
    "Não consigo entrar no SIGA",
    "O SIMLAM está fora do ar",
    "erro no SIGA-Licenciamento",
    "SIGA Hídrico não abre",
    "falha no siga fiscalização",
    "SIGA/Responsabilização dá erro",
    "não gera boleto no SIGA Arrecadação",
    "não consigo acessar minha conta",
  ]) {
    assert.equal(classificar(frase).setor, "CSTI", frase);
  }
  assert.equal(classificar("Erro no CAR").intencao, "pop_car", "CAR continua com o POP");
});

test("nome de sistema da SEMA vence palavras de hardware e de rede", () => {
  assert.equal(classificar("meu computador não abre o SIGA").setor, "CSTI");
  assert.equal(classificar("o SIGPAS travou no meu notebook").setor, "CSTI");
  assert.equal(classificar("minha internet está ok mas o SISFLORA não carrega").setor, "CSTI");
  assert.equal(classificar("Meu computador não liga").setor, "GATI", "sem sistema citado, continua hardware");
  assert.equal(classificar("não consigo acessar a internet").setor, "INFRA", "rede vem antes dos termos genéricos");
});

test("'siga' como verbo não vira chamado de sistema", () => {
  assert.equal(classificar("siga os passos abaixo, por favor").setor, "TRIAGEM");
  assert.equal(classificar("preciso de uma cadeira nova, siga a solicitação").setor, "TRIAGEM");
});
