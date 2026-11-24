// Cenário 14: registro de auditoria completo, sem segredos e à prova de adulteração (encadeado).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { TIPOS, verificarCadeia } from "../api/auditoria.mjs";
import { propostaPara, subirLaboratorio } from "./ajuda.mjs";

async function fluxoCompleto(lab) {
  await lab.agente("GET", "/api/car/MT-LAB-000001");
  await lab.agente("GET", "/api/car/MT-LAB-999999");
  await lab.anonimo("GET", "/api/car/MT-LAB-000001");
  await lab.agente("POST", "/api/propostas", "{quebrado", { "Content-Type": "application/json" });
  await lab.agente("POST", "/api/propostas", { numero: "MT-LAB-000002" });
  const { pedido } = await propostaPara(lab, "MT-LAB-000001");
  await lab.agente("POST", "/api/sincronizacoes", pedido);
  await lab.aprovador("POST", "/api/aprovacoes", { proposta_id: pedido.proposta_id, decisao: "aprovada", motivo: "ok" });
  await lab.agente("POST", "/api/sincronizacoes", pedido);
}

test("cenário 14: a auditoria registra consulta, proposta, decisão, tentativa, execução, bloqueio, erro e acesso negado", async () => {
  const lab = await subirLaboratorio();
  try {
    await fluxoCompleto(lab);
    const registros = lab.auditoria();
    assert.deepEqual([...new Set(registros.map((r) => r.tipo))].sort(), [...TIPOS].sort());
    const execucao = registros.find((r) => r.tipo === "execucao");
    assert.equal(execucao.antes.versao, 3);
    assert.equal(execucao.depois.versao, 4);
    assert.ok(execucao.diferencas.length >= 4);
    assert.equal(execucao.aprovador_id, "aprov-sti-01");
    assert.deepEqual(execucao.ator, { tipo: "agente", id: "agente-claude-code" });
    const decisao = registros.find((r) => r.tipo === "decisao");
    assert.deepEqual(decisao.ator, { tipo: "aprovador", id: "aprov-sti-01" });
    const bloqueios = registros.filter((r) => r.tipo === "bloqueio").map((r) => r.motivos.map((m) => m.codigo).join());
    assert.deepEqual(bloqueios, ["INTERVALO_24H", "SEM_DECISAO_HUMANA"]);
  } finally {
    await lab.fechar();
  }
});

test("a auditoria não contém token, chaves nem impressões de chaves", async () => {
  const lab = await subirLaboratorio();
  try {
    await fluxoCompleto(lab);
    const texto = readFileSync(lab.arquivoAuditoria, "utf8");
    assert.ok(!texto.includes(lab.credenciais.token));
    for (const chave of Object.values(lab.credenciais.chaves)) assert.ok(!texto.includes(chave));
    assert.ok(!/chave_hash|token_hash|authorization/i.test(texto));
  } finally {
    await lab.fechar();
  }
});

test("a cadeia da auditoria confere e denuncia linha alterada ou apagada", async () => {
  const lab = await subirLaboratorio();
  try {
    await fluxoCompleto(lab);
    const original = readFileSync(lab.arquivoAuditoria, "utf8");
    const ok = verificarCadeia(lab.arquivoAuditoria);
    assert.equal(ok.ok, true);
    assert.equal(ok.total, 11);

    const linhas = original.trim().split("\n");
    const alterada = JSON.parse(linhas[3]);
    alterada.resultado = "adulterado";
    writeFileSync(lab.arquivoAuditoria, [...linhas.slice(0, 3), JSON.stringify(alterada), ...linhas.slice(4)].join("\n") + "\n");
    const r1 = verificarCadeia(lab.arquivoAuditoria);
    assert.equal(r1.ok, false);
    assert.match(r1.problema, /Registro 4: conteúdo alterado/);

    writeFileSync(lab.arquivoAuditoria, [...linhas.slice(0, 5), ...linhas.slice(6)].join("\n") + "\n");
    const r2 = verificarCadeia(lab.arquivoAuditoria);
    assert.equal(r2.ok, false);
    assert.match(r2.problema, /fora de ordem/);
  } finally {
    await lab.fechar();
  }
});
