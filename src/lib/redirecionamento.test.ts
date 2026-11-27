// Achado A-02 (Sprint 24.1): retorno depois do login só para a própria origem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DESTINO_PADRAO, destinoSeguro } from "./redirecionamento.ts";

test("caminhos internos válidos voltam como estão", () => {
  assert.equal(destinoSeguro("/chamados"), "/chamados");
  assert.equal(destinoSeguro("/chamados/INC-0492?aba=historico#fim"), "/chamados/INC-0492?aba=historico#fim");
  assert.equal(destinoSeguro("/visao-geral"), "/visao-geral");
});

test("A-02: os desvios confirmados na auditoria vão para o destino padrão", () => {
  for (const ataque of ["/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/ /evil.example", "/\\/evil.example"]) {
    assert.equal(destinoSeguro(ataque), DESTINO_PADRAO, JSON.stringify(ataque));
  }
});

test("outros domínios, protocolos e formatos estranhos vão para o destino padrão", () => {
  for (const v of ["//evil.example", "https://evil.example", "javascript:alert(1)", "evil.example", "", null, undefined, "/".padEnd(3000, "a")]) {
    assert.equal(destinoSeguro(v), DESTINO_PADRAO, JSON.stringify(v));
  }
});

test("caminho codificado não escapa (o navegador não decodifica %2F nem %5C como barra)", () => {
  assert.equal(destinoSeguro("/%2F%2Fevil.example"), "/%2F%2Fevil.example");
  assert.equal(destinoSeguro("/%5Cevil.example"), "/%5Cevil.example");
  assert.equal(new URL(destinoSeguro("/%5Cevil.example"), "https://sti-atende.vercel.app").host, "sti-atende.vercel.app");
});

test("não volta para o login nem para as APIs", () => {
  assert.equal(destinoSeguro("/login"), DESTINO_PADRAO);
  assert.equal(destinoSeguro("/api/eu"), DESTINO_PADRAO);
});
