// Achado A-11 (Sprint 24.2): /api/health público só com o essencial; limpeza só pelo agendamento.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cronAutorizado, podeLimpar, resumoPublico } from "./health-acesso.ts";

const SEGREDO = "segredo-ficticio-do-cron-123";

test("agendamento autorizado só com o cabeçalho exato", () => {
  assert.equal(cronAutorizado(`Bearer ${SEGREDO}`, SEGREDO), true);
  assert.equal(cronAutorizado(`Bearer ${SEGREDO}x`, SEGREDO), false);
  assert.equal(cronAutorizado("Bearer ", SEGREDO), false);
  assert.equal(cronAutorizado(null, SEGREDO), false);
  assert.equal(cronAutorizado(`Bearer ${SEGREDO}`, undefined), false, "sem segredo configurado, ninguém é o cron");
  assert.equal(cronAutorizado("Bearer curto", "curto"), false, "segredo curto demais não vale");
});

test("limpeza: com segredo, só o agendamento; sem segredo, como antes", () => {
  assert.equal(podeLimpar(true, SEGREDO), true);
  assert.equal(podeLimpar(false, SEGREDO), false);
  assert.equal(podeLimpar(false, undefined), true);
});

test("o público vê só status, versão e hora", () => {
  const completo = { status: "ok", versao: "1.19.0", geradoEm: "2026-11-27T20:00:00Z", commit: "abc1234", memoriaMB: 120, verificacoes: [{ nome: "Assistente IA (Gemini x)" }] };
  assert.deepEqual(resumoPublico(completo), { status: "ok", versao: "1.19.0", geradoEm: "2026-11-27T20:00:00Z" });
});
