// Achados A-05 e A-06 (Sprint 24.2): política da troca de senha (ASVS 5.0 V6.2.x).
import { test } from "node:test";
import assert from "node:assert/strict";
import { problemasSenha } from "./senha.ts";

test("frase longa e própria passa (sem regras de composição)", () => {
  assert.deepEqual(problemasSenha("cavalo bateria grampo correto"), []);
  assert.deepEqual(problemasSenha("minha frase de mais de quinze letras"), []);
});

test("V6.2.1: menos de 8 caracteres é recusada", () => {
  assert.equal(problemasSenha("aB3$xY7").length, 1);
});

test("V6.2.9 e V6.2.8: aceita 64 caracteres; recusa o que passaria de 72 bytes (sem corte escondido)", () => {
  const frase64 = "correto cavalo bateria grampo ".repeat(3).slice(0, 64);
  assert.equal(frase64.length, 64);
  assert.deepEqual(problemasSenha(frase64), []);
  assert.ok(problemasSenha("x".repeat(65)).some((p) => p.includes("no máximo")));
  assert.ok(problemasSenha("ç".repeat(40)).some((p) => p.includes("no máximo")), "40 letras com acento passam de 72 bytes");
});

test("V6.2.4: senhas mais usadas são recusadas, sem diferenciar maiúsculas", () => {
  for (const s of ["Password123", "12345678", "qwerty123", "Senha123", "mudar123"]) assert.ok(problemasSenha(s).some((p) => p.includes("mais usadas")), s);
});

test("V6.1.2 e V6.2.11: palavras do contexto (SEMA, SIMLAM, senha...) são recusadas", () => {
  for (const s of ["Sema-MT-2026!", "meuSIMLAMseguro", "Cuiabá é quente demais", "SenhaForte!!2026"]) assert.ok(problemasSenha(s).some((p) => p.includes("palavras ligadas")), s);
});

test("o próprio e-mail e a senha atual são recusados", () => {
  assert.ok(problemasSenha("fulano.ficticio-2026-forte", { email: "fulano.ficticio@example.com" }).some((p) => p.includes("e-mail")));
  assert.ok(problemasSenha("cavalo bateria grampo correto", { atual: "cavalo bateria grampo correto" }).some((p) => p.includes("diferente")));
});
