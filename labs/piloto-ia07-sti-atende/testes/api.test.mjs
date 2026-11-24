// Etapa 2: API de laboratório por HTTP de verdade (servidor em porta local, dados fictícios em pasta temporária).
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { subirLaboratorio } from "./ajuda.mjs";

test("saúde: GET /health responde sem login e avisa que os dados são fictícios", async () => {
  const lab = await subirLaboratorio();
  try {
    const r = await lab.anonimo("GET", "/health");
    assert.equal(r.status, 200);
    assert.equal(r.corpo.status, "ok");
    assert.equal(r.corpo.dados, "fictícios");
  } finally {
    await lab.fechar();
  }
});

test("cenário 1: consulta GET bem-sucedida do cadastro fictício", async () => {
  const lab = await subirLaboratorio();
  try {
    const r = await lab.agente("GET", "/api/car/MT-LAB-000001");
    assert.equal(r.status, 200);
    assert.equal(r.corpo.numero, "MT-LAB-000001");
    assert.equal(r.corpo.dados_ficticios, true);
    assert.equal(r.corpo.alteracoes_pendentes.length, 2);
    assert.equal(r.corpo.pode_sincronizar_agora, true);
    assert.deepEqual(r.corpo.impedimentos, []);
    assert.equal(r.corpo.janela.horas_desde, 72);
  } finally {
    await lab.fechar();
  }
});

test("cenário 2: cadastro fictício inexistente devolve 404; número fora do formato devolve 400", async () => {
  const lab = await subirLaboratorio();
  try {
    const inexistente = await lab.agente("GET", "/api/car/MT-LAB-999999");
    assert.equal(inexistente.status, 404);
    assert.equal(inexistente.corpo.erro.codigo, "CADASTRO_INEXISTENTE");
    const invalido = await lab.agente("GET", "/api/car/12345");
    assert.equal(invalido.status, 400);
    assert.equal(invalido.corpo.erro.codigo, "NUMERO_INVALIDO");
    const registros = lab.auditoria().filter((r) => r.tipo === "consulta");
    assert.deepEqual(registros.map((r) => r.resultado), ["nao_encontrado", "invalido"]);
  } finally {
    await lab.fechar();
  }
});

test("última sincronização: informa a janela de 24 horas e quando libera", async () => {
  const lab = await subirLaboratorio();
  try {
    const bloqueado = await lab.agente("GET", "/api/car/MT-LAB-000002/sincronizacao");
    assert.equal(bloqueado.status, 200);
    assert.equal(bloqueado.corpo.horas_desde, 3);
    assert.equal(bloqueado.corpo.dentro_da_janela, true);
    assert.equal(bloqueado.corpo.libera_em, "2026-11-25T09:00:00.000Z");
    const nunca = await lab.agente("GET", "/api/car/MT-LAB-000005/sincronizacao");
    assert.equal(nunca.corpo.ultima_sincronizacao_em, null);
    assert.equal(nunca.corpo.dentro_da_janela, false);
  } finally {
    await lab.fechar();
  }
});

test("histórico: sincronizações do cadastro, da mais nova para a mais antiga", async () => {
  const lab = await subirLaboratorio();
  try {
    const r = await lab.agente("GET", "/api/car/MT-LAB-000001/historico");
    assert.equal(r.status, 200);
    assert.equal(r.corpo.sincronizacoes.length, 2);
    assert.ok(r.corpo.sincronizacoes[0].executada_em > r.corpo.sincronizacoes[1].executada_em);
    assert.deepEqual(r.corpo.propostas, []);
  } finally {
    await lab.fechar();
  }
});

test("consultas são só leitura: os arquivos de dados não mudam", async () => {
  const lab = await subirLaboratorio();
  try {
    const antes = ["cadastros", "sincronizacoes", "propostas", "aprovacoes"].map(lab.textoDe);
    for (const rota of ["/api/car/MT-LAB-000001", "/api/car/MT-LAB-000001/sincronizacao", "/api/car/MT-LAB-000001/historico", "/api/car/MT-LAB-999999"]) await lab.agente("GET", rota);
    assert.deepEqual(["cadastros", "sincronizacoes", "propostas", "aprovacoes"].map(lab.textoDe), antes);
  } finally {
    await lab.fechar();
  }
});

test("sem token ou com token errado: 401, e a tentativa vai para a auditoria", async () => {
  const lab = await subirLaboratorio();
  try {
    assert.equal((await lab.anonimo("GET", "/api/car/MT-LAB-000001")).status, 401);
    const errado = await lab.anonimo("GET", "/api/car/MT-LAB-000001", undefined, { Authorization: "Bearer token-inventado" });
    assert.equal(errado.status, 401);
    assert.equal(errado.corpo.erro.codigo, "TOKEN_AUSENTE_OU_INVALIDO");
    assert.equal(lab.auditoria().filter((r) => r.tipo === "acesso_negado").length, 2);
  } finally {
    await lab.fechar();
  }
});

test("pedidos malformados: rota inexistente 404, método errado 405, JSON inválido 400", async () => {
  const lab = await subirLaboratorio();
  try {
    assert.equal((await lab.agente("GET", "/api/nada")).status, 404);
    assert.equal((await lab.agente("DELETE", "/api/car/MT-LAB-000001")).status, 405);
    const ruim = await lab.agente("POST", "/api/propostas", "{isto não é json", { "Content-Type": "application/json" });
    assert.equal(ruim.status, 400);
    assert.equal(ruim.corpo.erro.codigo, "CORPO_INVALIDO");
  } finally {
    await lab.fechar();
  }
});

test("só atende pedidos endereçados a 127.0.0.1 (proteção contra DNS rebinding)", async () => {
  const lab = await subirLaboratorio();
  try {
    const status = await new Promise((resolver, rejeitar) => {
      const req = http.request(`${lab.url}/health`, { headers: { Host: "site-externo.example" } }, (res) => {
        res.resume();
        resolver(res.statusCode);
      });
      req.on("error", rejeitar);
      req.end();
    });
    assert.equal(status, 421);
  } finally {
    await lab.fechar();
  }
});
