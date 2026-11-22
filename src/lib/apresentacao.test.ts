import { test } from "node:test";
import assert from "node:assert/strict";
import { apresentacaoLigada } from "./apresentacao.ts";

test("aviso de dados fictícios: só liga com { ativo: true }", () => {
  assert.equal(apresentacaoLigada({ ativo: true }), true);
  for (const v of [undefined, null, {}, { ativo: false }, { ativo: "true" }, true, "sim", 1]) assert.equal(apresentacaoLigada(v), false, JSON.stringify(v));
});
