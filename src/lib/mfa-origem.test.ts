// Achados A-03 (MFA da STI) e A-19 (origem dos pedidos), Sprint 24.2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { codigoTotpValido, exigeMfa, liberadaSemMfa } from "./mfa.ts";
import { origemPermitida } from "./origem.ts";

test("A-03: MFA obrigatório só para a STI (decisão de 27/11)", () => {
  assert.equal(exigeMfa("sti"), true);
  assert.equal(exigeMfa("servidor"), false);
  assert.equal(exigeMfa("externo"), false);
  assert.equal(exigeMfa(null), false);
});

test("A-03: antes do segundo fator, a STI só abre a tela do MFA, sair e os dados mínimos", () => {
  for (const livre of ["/mfa", "/api/auth/mfa", "/api/auth/mfa/verificar", "/api/auth/logout", "/api/eu"]) assert.equal(liberadaSemMfa(livre), true, livre);
  for (const fechada of ["/visao-geral", "/api/chamados/lista", "/api/ia/seguranca", "/conta", "/mfa-falso", "/api/euu"]) assert.equal(liberadaSemMfa(fechada), false, fechada);
});

test("A-03: código do autenticador só com 6 dígitos", () => {
  assert.equal(codigoTotpValido("123456"), true);
  for (const v of ["12345", "1234567", "12345a", "", null, 123456]) assert.equal(codigoTotpValido(v), false, String(v));
});

const propria = { origin: "https://sti-atende.vercel.app", host: "sti-atende.vercel.app" };

test("A-19: pedidos que alteram dados só da própria origem", () => {
  assert.equal(origemPermitida("POST", "https://sti-atende.vercel.app", propria), true);
  assert.equal(origemPermitida("POST", "https://evil.example", propria), false);
  assert.equal(origemPermitida("PATCH", "https://sti-atende.vercel.app.evil.example", propria), false);
  assert.equal(origemPermitida("DELETE", "null", propria), false);
  assert.equal(origemPermitida("PUT", "não é url", propria), false);
});

test("A-19: leitura e pedidos sem Origin (cron, ferramentas) seguem como antes", () => {
  assert.equal(origemPermitida("GET", "https://evil.example", propria), true);
  assert.equal(origemPermitida("POST", null, propria), true);
});

test("A-19: atrás de um proxy, vale o host público", () => {
  assert.equal(origemPermitida("POST", "https://sti-atende.vercel.app", { origin: "http://localhost:3000", host: "sti-atende.vercel.app" }), true);
});
