import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO_PADRAO } from "./catalogo.ts";
import { escolherProcedimento, normalizarProcedimento, validarProcedimento, type Procedimento } from "./conhecimento.ts";

const servico = (id: string) => CATALOGO_PADRAO.find((s) => s.id === id)!;
const proc = (p: Partial<Procedimento> & Pick<Procedimento, "id" | "servicoId" | "gatilhos">): Procedimento => ({
  titulo: `Procedimento ${p.id}`,
  passos: ["Faça isto"],
  fonte: "POP CSTI nº 1",
  publico: ["externo", "servidor", "sti"],
  ativo: true,
  ...p,
});

const base = [
  proc({ id: "bloqueio-siga", servicoId: "siga", gatilhos: ["usuario bloqueado", "conta bloqueada"] }),
  proc({ id: "bloqueio-lic", servicoId: "siga-licenciamento", gatilhos: ["usuario bloqueado"] }),
  proc({ id: "guia", servicoId: "sisflora", gatilhos: ["guia nao emite"], publico: ["servidor"] }),
  proc({ id: "inativo", servicoId: "simlam", gatilhos: ["tela branca"], ativo: false }),
];

test("base vazia ou sem gatilho no texto: nenhum procedimento (o agente vai ao resumo, nunca inventa)", () => {
  assert.equal(escolherProcedimento("usuario bloqueado", servico("siga-hidrico"), [], "externo"), null);
  assert.equal(escolherProcedimento("a tela fica cinza", servico("siga-hidrico"), base, "externo"), null);
  assert.equal(escolherProcedimento("usuario bloqueado", null, base, "externo"), null, "sem serviço identificado");
});

test("procedimento do sistema principal vale para os módulos; o do próprio módulo tem preferência", () => {
  assert.equal(escolherProcedimento("aparece usuário bloqueado", servico("siga-hidrico"), base, "externo")?.procedimento.id, "bloqueio-siga");
  assert.equal(escolherProcedimento("aparece usuário bloqueado", servico("siga-licenciamento"), base, "externo")?.procedimento.id, "bloqueio-lic");
});

test("gatilho com erro de digitação também vale", () => {
  const r = escolherProcedimento("diz usuario bloquaedo", servico("siga-hidrico"), base, "externo");
  assert.equal(r?.procedimento.id, "bloqueio-siga");
  assert.equal(r?.aproximado, true);
});

test("respeita perfil, ativo e o que já foi tentado na conversa", () => {
  assert.equal(escolherProcedimento("guia nao emite", servico("sisflora"), base, "externo"), null, "só para usuário interno");
  assert.equal(escolherProcedimento("guia nao emite", servico("sisflora"), base, "servidor")?.procedimento.id, "guia");
  assert.equal(escolherProcedimento("tela branca", servico("simlam"), base, "externo"), null, "desativado");
  assert.equal(escolherProcedimento("usuario bloqueado", servico("siga-licenciamento"), base, "externo", ["bloqueio-lic"])?.procedimento.id, "bloqueio-siga");
  assert.equal(escolherProcedimento("usuario bloqueado", servico("siga-licenciamento"), base, "externo", ["bloqueio-lic", "bloqueio-siga"]), null);
});

test("validação: fonte oficial, gatilhos, passos, serviço e perfil obrigatórios", () => {
  const ok = normalizarProcedimento(proc({ id: "x", servicoId: "siga", gatilhos: [" usuario bloqueado ", "usuário bloqueado", ""], passos: ["  Passo  1 ", ""] }));
  assert.deepEqual(ok.gatilhos, ["usuario bloqueado"]);
  assert.deepEqual(ok.passos, ["Passo 1"]);
  assert.deepEqual(validarProcedimento(ok, CATALOGO_PADRAO), []);
  const erros = (p: Partial<Procedimento>) => validarProcedimento({ ...ok, ...p }, CATALOGO_PADRAO).join(" | ");
  assert.match(erros({ fonte: "" }), /fonte oficial/);
  assert.match(erros({ gatilhos: [] }), /ao menos um gatilho/);
  assert.match(erros({ passos: [] }), /ao menos um passo/);
  assert.match(erros({ servicoId: "nao-existe" }), /serviço do catálogo/);
  assert.match(erros({ publico: [] }), /ao menos um perfil/);
  assert.match(erros({ passos: Array.from({ length: 16 }, (_, i) => `p${i}`) }), /Até 15 passos/);
});
