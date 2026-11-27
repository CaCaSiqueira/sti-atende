// Achado A-10 (Sprint 24.2): eventos de segurança sem dado pessoal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { detalheSeguro, metodoValido, pseudonimizarIp, rotaSegura } from "./eventos-seguranca-regras.ts";

test("IP pseudonimizado: sempre o mesmo para a mesma chave, diferente com outra chave, nunca o IP em claro", () => {
  const a = pseudonimizarIp("203.0.113.7", "chave-ficticia-1");
  assert.match(a ?? "", /^[0-9a-f]{16}$/);
  assert.equal(a, pseudonimizarIp("203.0.113.7", "chave-ficticia-1"));
  assert.notEqual(a, pseudonimizarIp("203.0.113.7", "chave-ficticia-2"));
  assert.ok(!(a ?? "").includes("203"));
  assert.equal(pseudonimizarIp(null, "x"), null);
  assert.equal(pseudonimizarIp("local", "x"), null);
  assert.equal(pseudonimizarIp("203.0.113.7", ""), null, "sem chave, não grava nada");
});

test("detalhe só com valores curtos; texto livre, e-mail e chaves estranhas são descartados", () => {
  assert.deepEqual(
    detalheSeguro({ motivo: "nao_e_dono", tentativas: 3, ok: false, texto: "Meu nome é Fulano e meu CPF é 529.982.247-25", email: "pessoa@example.com", "Chave Estranha": "x" }),
    { motivo: "nao_e_dono", tentativas: 3, ok: false },
  );
});

test("método e rota normalizados; a consulta (que pode ter termo de busca) não é registrada", () => {
  assert.equal(metodoValido("post"), "POST");
  assert.equal(metodoValido("TRACE"), null);
  assert.equal(rotaSegura("/api/chamados/lista?busca=Fulano"), "/api/chamados/lista");
  assert.equal(rotaSegura("/x".repeat(200))?.length, 200);
});
