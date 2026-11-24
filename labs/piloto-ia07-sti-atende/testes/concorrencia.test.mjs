// Duas (ou mais) execuções simultâneas com a MESMA autorização: só uma pode gravar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { propostaPara, subirLaboratorio } from "./ajuda.mjs";

test("5 execuções simultâneas com a mesma aprovação: exatamente 1 grava, as outras são recusadas", async () => {
  const lab = await subirLaboratorio();
  try {
    const { pedido } = await propostaPara(lab, "MT-LAB-000001", "aprovada");
    const sincronizacoesAntes = lab.lerJson("sincronizacoes").length;
    const respostas = await Promise.all(Array.from({ length: 5 }, () => lab.agente("POST", "/api/sincronizacoes", pedido)));
    const status = respostas.map((r) => r.status).sort();
    assert.deepEqual(status, [200, 409, 409, 409, 409]);
    for (const r of respostas.filter((x) => x.status === 409)) assert.ok(r.corpo.erro.motivos.some((m) => m.codigo === "APROVACAO_JA_UTILIZADA"));
    assert.equal(lab.lerJson("sincronizacoes").length, sincronizacoesAntes + 1, "uma única sincronização gravada");
    assert.equal(lab.lerJson("cadastros").find((c) => c.numero === "MT-LAB-000001").versao, 4, "a versão subiu uma vez só");
    const tipos = lab.auditoria().map((r) => r.tipo);
    assert.equal(tipos.filter((t) => t === "tentativa_execucao").length, 5);
    assert.equal(tipos.filter((t) => t === "execucao").length, 1);
    assert.equal(tipos.filter((t) => t === "bloqueio").length, 4);
  } finally {
    await lab.fechar();
  }
});

test("propostas iguais pedidas ao mesmo tempo viram uma só", async () => {
  const lab = await subirLaboratorio();
  try {
    const respostas = await Promise.all(Array.from({ length: 4 }, () => lab.agente("POST", "/api/propostas", { numero: "MT-LAB-000005" })));
    assert.deepEqual(respostas.map((r) => r.status).sort(), [200, 200, 200, 201]);
    assert.equal(new Set(respostas.map((r) => r.corpo.proposta.id)).size, 1);
    assert.equal(lab.lerJson("propostas").length, 1);
  } finally {
    await lab.fechar();
  }
});
