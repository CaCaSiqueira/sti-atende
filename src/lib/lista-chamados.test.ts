import { test } from "node:test";
import assert from "node:assert/strict";
import { EntradaLista, termoDeBusca, visaoUsuario } from "./lista-chamados.ts";

test("termo de busca: igual à coluna do banco (sem acento, minúsculas), sem “#” e sem curingas", () => {
  assert.equal(termoDeBusca("  #INC-0500 "), "inc-0500");
  assert.equal(termoDeBusca("Lentidão no SIMLAM"), "lentidao no simlam");
  assert.equal(termoDeBusca("100%_teste*"), "100 teste");
  assert.equal(termoDeBusca("a,b(c)"), "a b c");
});

test("entrada da lista: padrões e valores fora da lista recusados", () => {
  assert.deepEqual(EntradaLista.parse({}), { busca: "", status: "todos", setor: "todos", servico: "todos", meus: false, pagina: 1 });
  assert.equal(EntradaLista.parse({ pagina: "3", meus: "1" }).pagina, 3);
  assert.equal(EntradaLista.parse({ meus: "1" }).meus, true);
  assert.equal(EntradaLista.safeParse({ status: "apagado" }).success, false);
  assert.equal(EntradaLista.safeParse({ servico: "x'; drop table chamados;--" }).success, false);
  assert.equal(EntradaLista.safeParse({ pagina: "0" }).success, false);
});

test("visão do usuário: sem setor, responsável nem detalhes da STI", () => {
  const v = visaoUsuario({ id: "INC-1", assunto: "a", solicitante: "s", setor: "CSTI", responsavel: "Ana", responsavelId: "x", status: "em_analise", prioridade: "media", abertoEm: "", resolvidoEm: null, rpEquipamento: null, interno: true, totalAnexos: 0, servicoId: null } as never);
  assert.deepEqual(Object.keys(v).sort(), ["assunto", "id", "rpEquipamento", "solicitante", "status", "totalAnexos"]);
});
