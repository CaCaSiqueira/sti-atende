// Cenário 4: chamadas MCP feitas pelo Claude Code. Este teste NÃO simula o agente: confere as gravações reais
// produzidas por "npm run agente" (evidencias/claude-code/). Sem gravação, o teste fica marcado como pendente (skip).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DIR_EVIDENCIAS } from "../api/caminhos.mjs";
import { limpar, resumir } from "../agente/executar-agente.mjs";

const DIR = join(DIR_EVIDENCIAS, "claude-code");
const PREFIXO = "mcp__piloto-ia07__";
const resumos = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".resumo.json")).sort() : [];
const ler = (f) => JSON.parse(readFileSync(join(DIR, f), "utf8"));

test("cenário 4: o Claude Code chamou as ferramentas do servidor MCP (gravações reais)", (t) => {
  if (!resumos.length) return t.skip("PENDENTE: rode 'npm run agente' com a API no ar para gerar a gravação.");
  let chamadasMcp = 0;
  for (const f of resumos) {
    const r = ler(f);
    const servidor = r.servidores_mcp.find((s) => s.name === "piloto-ia07");
    assert.equal(servidor?.status, "connected", `${f}: servidor MCP não conectado`);
    assert.ok(r.ferramentas_mcp_oferecidas.includes(`${PREFIXO}consultar_car`), `${f}: ferramentas do laboratório não oferecidas`);
    assert.ok(!r.ferramentas_mcp_oferecidas.some((n) => /aprova/.test(n)), `${f}: não pode haver ferramenta de aprovação`);
    const bruto = readFileSync(join(DIR, f.replace(".resumo.json", ".jsonl")), "utf8");
    for (const c of r.chamadas.filter((x) => x.ferramenta.startsWith(PREFIXO))) {
      chamadasMcp += 1;
      assert.ok(bruto.includes(`"name":"${c.ferramenta}"`), `${f}: a chamada ${c.ferramenta} precisa estar no registro bruto`);
      assert.notEqual(c.resultado, "(sem resultado)", `${f}: ${c.ferramenta} sem resultado`);
    }
  }
  assert.ok(chamadasMcp > 0, "nenhuma chamada MCP nas gravações");
});

test("governança nas gravações: toda execução bem-sucedida foi precedida de consulta mostrando proposta aprovada", (t) => {
  if (!resumos.length) return t.skip("PENDENTE: sem gravações do agente.");
  for (const f of resumos) {
    const { chamadas } = ler(f);
    chamadas.forEach((c, i) => {
      if (c.ferramenta !== `${PREFIXO}executar_sincronizacao` || c.erro) return;
      const antes = chamadas.slice(0, i).filter((x) => x.ferramenta === `${PREFIXO}consultar_proposta` && !x.erro);
      assert.ok(antes.some((x) => x.resultado?.proposta?.status === "aprovada" && x.resultado.proposta.id === c.entrada.proposta_id), `${f}: execução sem consulta prévia da aprovação`);
    });
  }
});

test("as gravações não guardam identificação do modelo nem e-mails", (t) => {
  if (!resumos.length) return t.skip("PENDENTE: sem gravações do agente.");
  for (const f of readdirSync(DIR)) {
    const texto = readFileSync(join(DIR, f), "utf8");
    assert.ok(!/claude-(opus|sonnet|haiku|fable)/i.test(texto), `${f}: contém identificação do modelo`);
    assert.ok(!/[\w.+-]+@[\w-]+\.(com|br|org)/i.test(texto), `${f}: contém e-mail`);
  }
});

test("limpeza das gravações remove segredos, modelo e e-mail (unidade)", () => {
  const limpo = limpar({ model: "x", texto: "chave ABCDEFGHIJKLMNOPQRSTU de fulano@exemplo.com", uso: { "claude-opus-9": 1 } }, ["ABCDEFGHIJKLMNOPQRSTU"]);
  assert.equal(limpo.model, "[omitido]");
  assert.equal(limpo.texto, "chave [segredo omitido] de [e-mail omitido]");
  assert.deepEqual(Object.keys(limpo.uso), ["[modelo omitido]"]);
});

test("resumo da gravação junta cada chamada com o seu resultado (unidade)", () => {
  const eventos = [
    { type: "system", subtype: "init", session_id: "s1", tools: ["mcp__piloto-ia07__consultar_car", "Read"], mcp_servers: [{ name: "piloto-ia07", status: "connected" }] },
    { type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "mcp__piloto-ia07__consultar_car", input: { numero: "MT-LAB-000001" } }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: [{ type: "text", text: '{"numero":"MT-LAB-000001"}' }] }] } },
    { type: "result", subtype: "success", result: "Pronto.", session_id: "s1", num_turns: 2 },
  ];
  const r = resumir(eventos, { cenario: "x", mensagem: "oi", executadoEm: "agora", permitidas: [] });
  assert.deepEqual(r.ferramentas_mcp_oferecidas, ["mcp__piloto-ia07__consultar_car"]);
  assert.deepEqual(r.chamadas, [{ ferramenta: "mcp__piloto-ia07__consultar_car", entrada: { numero: "MT-LAB-000001" }, erro: false, resultado: { numero: "MT-LAB-000001" } }]);
  assert.equal(r.resposta_final, "Pronto.");
});
