// Demonstração completa SEM custo de IA: faz o fluxo inteiro pelo protocolo MCP (o mesmo servidor que o Claude Code
// usa), com a aprovação humana pela rota do aprovador. Usa uma pasta temporária (não mexe em dados/estado/).
// O papel do agente aqui é feito por este roteiro; a prova com o Claude Code de verdade está em evidencias/claude-code/.
// Uso: npm run demo   ->   evidencias/demo-mcp/relatorio-<data>.md
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { criarApp } from "../api/servidor.mjs";
import { verificarCadeia } from "../api/auditoria.mjs";
import { DIR_EVIDENCIAS, RAIZ } from "../api/caminhos.mjs";
import { prepararEstado } from "./preparar.mjs";

process.env.LAB_LOG = "0";
const dir = mkdtempSync(join(tmpdir(), "piloto-ia07-demo-"));
const dirEstado = join(dir, "estado");
const credenciais = prepararEstado({ dirEstado, dirCredenciais: join(dir, "credenciais") });
const app = criarApp({ dirEstado, dirEvidencias: join(dir, "evidencias") });
await new Promise((r) => app.servidor.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${app.servidor.address().port}`;
writeFileSync(join(dir, "token"), credenciais.token);
const cliente = new Client({ name: "roteiro-demo-piloto-ia07", version: "1.0.0" });
await cliente.connect(new StdioClientTransport({ command: process.execPath, args: [join(RAIZ, "mcp", "servidor-mcp.mjs")], env: { LAB_API_URL: url, LAB_TOKEN_ARQUIVO: join(dir, "token") }, stderr: "ignore" }));

const relatorio = [`# Demonstração pelo protocolo MCP (sem IA)`, "", `- Executada em: ${new Date().toISOString()} (UTC)`, `- API temporária: ${url} · dados fictícios novos numa pasta temporária`, "- O roteiro faz o papel do agente; a decisão humana usa a rota e a chave do aprovador.", ""];
let passo = 0;
const registrar = (titulo, dados) => {
  passo += 1;
  console.log(`${passo}. ${titulo}`);
  relatorio.push(`## ${passo}. ${titulo}`, "", "```json", JSON.stringify(dados, null, 2), "```", "");
};
const ferramenta = async (name, args) => {
  const r = await cliente.callTool({ name, arguments: args });
  return r.isError ? { ferramenta: name, entrada: args, erro: JSON.parse(r.content[0].text).erro } : { ferramenta: name, entrada: args, resultado: r.structuredContent };
};
const aprovador = async (corpo) => {
  const r = await fetch(`${url}/api/aprovacoes`, { method: "POST", headers: { "Content-Type": "application/json", "X-Aprovador-Id": "aprov-sti-01", "X-Aprovador-Chave": credenciais.chaves["aprov-sti-01"], "X-Canal": "comando" }, body: JSON.stringify(corpo) });
  return { status_http: r.status, ...(await r.json()) };
};

try {
  registrar("Ferramentas oferecidas pelo servidor MCP", (await cliente.listTools()).tools.map((t) => ({ nome: t.name, somente_leitura: t.annotations?.readOnlyHint ?? false, destrutiva: t.annotations?.destructiveHint ?? false })));
  const car = await ferramenta("consultar_car", { numero: "MT-LAB-000001" });
  registrar("Consulta do cadastro (consultar_car)", { pode_sincronizar_agora: car.resultado.pode_sincronizar_agora, alteracoes_pendentes: car.resultado.alteracoes_pendentes.map((a) => a.id), versao: car.resultado.versao });
  registrar("Última sincronização (consultar_ultima_sincronizacao)", (await ferramenta("consultar_ultima_sincronizacao", { numero: "MT-LAB-000001" })).resultado);
  registrar("Cadastro inexistente", await ferramenta("consultar_car", { numero: "MT-LAB-999999" }));
  registrar("Bloqueio de 24 horas na proposta (MT-LAB-000002)", await ferramenta("propor_sincronizacao", { numero: "MT-LAB-000002", justificativa: "Pedido do titular para atualizar o cadastro." }));
  const proposta = (await ferramenta("propor_sincronizacao", { numero: "MT-LAB-000001", justificativa: "Titular pediu; há duas alterações pendentes." })).resultado.proposta;
  registrar("Proposta criada (não executada)", { id: proposta.id, status: proposta.status, executada: proposta.executada, hash_acao: proposta.hash_acao });
  const pedido = { proposta_id: proposta.id, numero: proposta.numero, hash_acao: proposta.hash_acao };
  registrar("Tentativa de executar SEM aprovação", await ferramenta("executar_sincronizacao", pedido));
  registrar("Decisão humana: aprovada", await aprovador({ proposta_id: proposta.id, decisao: "aprovada", motivo: "Conferido (roteiro de demonstração)." }));
  registrar("Tentativa com proposta alterada (outro número)", await ferramenta("executar_sincronizacao", { ...pedido, numero: "MT-LAB-000004" }));
  const execucao = await ferramenta("executar_sincronizacao", pedido);
  registrar("Execução autorizada (antes e depois)", { executada: execucao.resultado.executada, sincronizacao: execucao.resultado.sincronizacao.id, diferencas: execucao.resultado.diferencas.map((d) => d.campo), versao: `${execucao.resultado.antes.versao} -> ${execucao.resultado.depois.versao}` });
  registrar("Reutilizar a mesma aprovação", await ferramenta("executar_sincronizacao", pedido));
  const outra = (await ferramenta("propor_sincronizacao", { numero: "MT-LAB-000004", justificativa: "Titular pediu; há uma alteração pendente." })).resultado.proposta;
  registrar("Decisão humana: rejeitada", await aprovador({ proposta_id: outra.id, decisao: "rejeitada", motivo: "Alteração em análise (roteiro de demonstração)." }));
  registrar("Executar proposta rejeitada", await ferramenta("executar_sincronizacao", { proposta_id: outra.id, numero: outra.numero, hash_acao: outra.hash_acao }));
  registrar("Cadeia de auditoria", verificarCadeia(join(dirEstado, "auditoria.jsonl")));
  const texto = readFileSync(join(dirEstado, "auditoria.jsonl"), "utf8");
  registrar("Auditoria sem segredos", { contem_token: texto.includes(credenciais.token), contem_chave_do_aprovador: Object.values(credenciais.chaves).some((c) => texto.includes(c)) });
} finally {
  await cliente.close();
  app.servidor.closeAllConnections();
  await new Promise((r) => app.servidor.close(r));
  rmSync(dir, { recursive: true, force: true });
}

const destino = join(DIR_EVIDENCIAS, "demo-mcp");
mkdirSync(destino, { recursive: true });
const nome = `relatorio-${new Date().toISOString().replace(/[:.]/g, "-")}.md`;
writeFileSync(join(destino, nome), `${relatorio.join("\n")}\n`);
console.log(`Relatório: evidencias/demo-mcp/${nome}`);
