import { test } from "node:test";
import assert from "node:assert/strict";
import { PEDIDO_SIMULADO, estadoAposResposta } from "./integracao-car.ts";

test("sem adaptador real: pedido só registrado, marcado como simulação", () => {
  assert.deepEqual(estadoAposResposta(null), PEDIDO_SIMULADO);
  assert.equal(PEDIDO_SIMULADO.status, "solicitada");
  assert.equal(PEDIDO_SIMULADO.simulacao, true);
});

test("'concluída' só com protocolo devolvido pelo serviço", () => {
  assert.deepEqual(estadoAposResposta({ protocolo: "CAR-2026-001", situacao: "concluida" }), {
    status: "concluida",
    simulacao: false,
    protocolo: "CAR-2026-001",
    detalhe: null,
  });
  for (const protocolo of ["", "   "]) {
    const e = estadoAposResposta({ protocolo, situacao: "concluida" });
    assert.equal(e.status, "falhou", `protocolo "${protocolo}"`);
    assert.match(e.detalhe ?? "", /não rastreável/);
  }
});

test("serviço aceitou e ainda está processando: 'em processamento' com protocolo", () => {
  const e = estadoAposResposta({ protocolo: "CAR-2026-002", situacao: "em_processamento", mensagem: "Na fila do CAR" });
  assert.equal(e.status, "em_processamento");
  assert.equal(e.protocolo, "CAR-2026-002");
  assert.equal(e.simulacao, false);
});

test("erro ao chamar o serviço: 'falhou', com o motivo", () => {
  const e = estadoAposResposta(null, "Tempo esgotado ao chamar o CAR");
  assert.equal(e.status, "falhou");
  assert.equal(e.simulacao, false);
  assert.equal(e.detalhe, "Tempo esgotado ao chamar o CAR");
});
