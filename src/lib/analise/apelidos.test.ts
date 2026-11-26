// Apelidos dos analistas nas perguntas da Inteligência (Sprint 24). Nomes FICTÍCIOS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { apelidarAnalistas, apelido } from "./apelidos.ts";

const ANALISTAS = [
  { id: "a1", nome: "Ana Fictícia Souza" },
  { id: "a2", nome: "José Teste" },
];

test("nomes completos e primeiros nomes viram apelidos, com e sem acento", () => {
  const r = apelidarAnalistas("Quantos chamados a Ana Fictícia Souza resolveu? E o jose?", ANALISTAS);
  assert.equal(r.pergunta, "Quantos chamados a Analista A resolveu? E o Analista B?");
  assert.deepEqual(r.analistas, [
    { id: "a1", nome: "Analista A" },
    { id: "a2", nome: "Analista B" },
  ]);
});

test("a resposta da IA volta com os nomes verdadeiros", () => {
  const r = apelidarAnalistas("quantos a Ana resolveu", ANALISTAS);
  assert.deepEqual(r.deVolta(["Analista A", "sem responsável"]), ["Ana Fictícia Souza", "sem responsável"]);
});

test("não troca pedaço de palavra (Ana em 'análise', 'Banana')", () => {
  const r = apelidarAnalistas("chamados em análise no sistema Banana", ANALISTAS);
  assert.equal(r.pergunta, "chamados em análise no sistema Banana");
});

test("apelidos seguem A..Z e depois AA", () => {
  assert.equal(apelido(0), "Analista A");
  assert.equal(apelido(25), "Analista Z");
  assert.equal(apelido(26), "Analista AA");
});
