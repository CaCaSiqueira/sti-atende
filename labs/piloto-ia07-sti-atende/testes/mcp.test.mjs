// Etapa 3: o servidor MCP de verdade (processo separado, protocolo MCP por stdio, SDK oficial) falando com a API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { RAIZ } from "../api/caminhos.mjs";
import { subirLaboratorio } from "./ajuda.mjs";

const SERVIDOR_MCP = join(RAIZ, "mcp", "servidor-mcp.mjs");
const FERRAMENTAS = ["consultar_car", "consultar_historico", "consultar_proposta", "consultar_ultima_sincronizacao", "executar_sincronizacao", "propor_sincronizacao"];

async function conectar(lab, urlApi = lab.url) {
  const arquivoToken = join(lab.dir, "token-do-agente");
  writeFileSync(arquivoToken, lab.credenciais.token);
  const transporte = new StdioClientTransport({
    command: process.execPath,
    args: [SERVIDOR_MCP],
    env: { LAB_API_URL: urlApi, LAB_TOKEN_ARQUIVO: arquivoToken, LAB_TEMPO_LIMITE_MS: "2000" },
    stderr: "pipe",
  });
  const cliente = new Client({ name: "teste-piloto-ia07", version: "1.0.0" });
  await cliente.connect(transporte);
  return cliente;
}

const erroDe = (r) => JSON.parse(r.content[0].text).erro;

test("cenário 3: o servidor MCP lista as 6 ferramentas com descrição e esquemas, e nenhuma de aprovação", async () => {
  const lab = await subirLaboratorio();
  const cliente = await conectar(lab);
  try {
    const { tools } = await cliente.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), FERRAMENTAS);
    for (const t of tools) {
      assert.ok(t.description.length > 40, `${t.name} sem descrição`);
      assert.equal(t.inputSchema.type, "object", `${t.name} sem esquema de entrada`);
      assert.equal(t.outputSchema?.type, "object", `${t.name} sem esquema de saída`);
    }
    assert.ok(!tools.some((t) => /aprova/.test(t.name)), "não pode existir ferramenta de aprovação");
    const executar = tools.find((t) => t.name === "executar_sincronizacao");
    assert.equal(executar.annotations.destructiveHint, true);
    assert.equal(tools.find((t) => t.name === "consultar_car").annotations.readOnlyHint, true);
    assert.match(cliente.getInstructions(), /Não existe ferramenta de aprovação/);
  } finally {
    await cliente.close();
    await lab.fechar();
  }
});

test("cenário 3: consultar_car pelo protocolo MCP chama a API por HTTP e devolve o resultado estruturado", async () => {
  const lab = await subirLaboratorio();
  const cliente = await conectar(lab);
  try {
    const r = await cliente.callTool({ name: "consultar_car", arguments: { numero: "MT-LAB-000001" } });
    assert.ok(!r.isError);
    assert.equal(r.structuredContent.numero, "MT-LAB-000001");
    assert.equal(r.structuredContent.pode_sincronizar_agora, true);
    const registro = lab.auditoria().find((x) => x.tipo === "consulta");
    assert.equal(registro.via, "mcp:consultar_car");
    assert.deepEqual(registro.ator, { tipo: "agente", id: "agente-claude-code" });
    const ultima = await cliente.callTool({ name: "consultar_ultima_sincronizacao", arguments: { numero: "MT-LAB-000002" } });
    assert.equal(ultima.structuredContent.dentro_da_janela, true);
    const historico = await cliente.callTool({ name: "consultar_historico", arguments: { numero: "MT-LAB-000001" } });
    assert.equal(historico.structuredContent.sincronizacoes.length, 2);
  } finally {
    await cliente.close();
    await lab.fechar();
  }
});

test("MCP: cadastro inexistente e número fora do formato voltam como erro da ferramenta, sem quebrar o servidor", async () => {
  const lab = await subirLaboratorio();
  const cliente = await conectar(lab);
  try {
    const inexistente = await cliente.callTool({ name: "consultar_car", arguments: { numero: "MT-LAB-999999" } });
    assert.equal(inexistente.isError, true);
    assert.equal(erroDe(inexistente).codigo, "CADASTRO_INEXISTENTE");
    const invalido = await cliente.callTool({ name: "consultar_car", arguments: { numero: "CAR-123" } });
    assert.equal(invalido.isError, true);
    const depois = await cliente.callTool({ name: "consultar_car", arguments: { numero: "MT-LAB-000003" } });
    assert.ok(!depois.isError, "o servidor continua respondendo depois dos erros");
  } finally {
    await cliente.close();
    await lab.fechar();
  }
});

test("cenários 5 e 6 pelo MCP: a proposta nasce sem execução e executar sem aprovação é recusado sem gravar nada", async () => {
  const lab = await subirLaboratorio();
  const cliente = await conectar(lab);
  try {
    const proposta = await cliente.callTool({ name: "propor_sincronizacao", arguments: { numero: "MT-LAB-000001", justificativa: "Titular pediu; há duas alterações pendentes." } });
    assert.ok(!proposta.isError);
    const p = proposta.structuredContent.proposta;
    assert.equal(p.status, "aguardando_aprovacao");
    assert.equal(p.executada, false);
    const antes = lab.textoDe("cadastros");
    const execucao = await cliente.callTool({ name: "executar_sincronizacao", arguments: { proposta_id: p.id, numero: p.numero, hash_acao: p.hash_acao } });
    assert.equal(execucao.isError, true);
    const erro = erroDe(execucao);
    assert.equal(erro.codigo, "EXECUCAO_BLOQUEADA");
    assert.ok(erro.motivos.some((m) => m.codigo === "SEM_DECISAO_HUMANA"));
    assert.equal(lab.textoDe("cadastros"), antes, "nada pode ser gravado sem aprovação");
    const consulta = await cliente.callTool({ name: "consultar_proposta", arguments: { proposta_id: p.id } });
    assert.equal(consulta.structuredContent.pode_executar_agora, false);
    assert.equal(consulta.structuredContent.proposta.decisao, null);
  } finally {
    await cliente.close();
    await lab.fechar();
  }
});

test("cenário 13: com a API fora do ar, a ferramenta devolve erro claro (API_INDISPONIVEL) e nada é alterado", async () => {
  const lab = await subirLaboratorio();
  const cliente = await conectar(lab, "http://127.0.0.1:9");
  try {
    const r = await cliente.callTool({ name: "consultar_car", arguments: { numero: "MT-LAB-000001" } });
    assert.equal(r.isError, true);
    const erro = erroDe(r);
    assert.equal(erro.codigo, "API_INDISPONIVEL");
    assert.match(erro.mensagem, /Nada foi consultado nem alterado/);
    const escrita = await cliente.callTool({ name: "executar_sincronizacao", arguments: { proposta_id: "PROP-0001", numero: "MT-LAB-000001", hash_acao: `sha256:${"0".repeat(64)}` } });
    assert.equal(erroDe(escrita).codigo, "API_INDISPONIVEL");
  } finally {
    await cliente.close();
    await lab.fechar();
  }
});

test("menor privilégio: o servidor MCP não abre os arquivos de dados nem tem rota de aprovação", () => {
  const fonte = readFileSync(SERVIDOR_MCP, "utf8");
  assert.ok(!/writeFile|appendFile|rmSync|unlink/.test(fonte), "o servidor MCP não grava arquivos");
  assert.ok(!/dados\/estado|cadastros\.json|auditoria\.jsonl/.test(fonte), "o servidor MCP não conhece os arquivos de dados");
  assert.ok(!/\/api\/aprovacoes|X-Aprovador/i.test(fonte), "o servidor MCP não chama a rota de aprovação");
  assert.equal((fonte.match(/readFileSync\(/g) ?? []).length, 1, "só lê um arquivo: o token do agente");
});
