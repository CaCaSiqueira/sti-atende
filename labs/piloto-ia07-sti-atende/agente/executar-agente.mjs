// Executa o agente Claude Code DE VERDADE (modo sem tela, "claude -p") com o servidor MCP do laboratório e grava a
// execução completa como evidência em evidencias/claude-code/.
//
// Uso:
//   npm run agente -- --cenario <nome> --mensagem "<texto do usuário>" [--continuar] [--permitir-execucao]
//   npm run agente -- --so-preparar      (prepara a pasta e mostra o comando para usar o Claude Code interativo)
//
// - Roda numa pasta de trabalho FORA do repositório (pasta temporária do sistema), com cópia de agente/CLAUDE.md e
//   agente/.claude/settings.json: assim o agente não carrega as instruções do STI Atende principal.
// - Só o servidor MCP do laboratório (--strict-mcp-config) e só as ferramentas permitidas (--allowedTools).
//   Bash, leitura e edição de arquivos e internet ficam bloqueados (--disallowedTools).
// - "executar_sincronizacao" só entra na lista de permitidas com --permitir-execucao (decisão do operador humano
//   desta execução). Mesmo permitida, a API recusa a escrita sem aprovação humana válida registrada.
// - --continuar retoma a mesma conversa (mesma sessão) da execução anterior.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { DIR_CREDENCIAIS, DIR_EVIDENCIAS, RAIZ, URL_API } from "../api/caminhos.mjs";

const PREFIXO = "mcp__piloto-ia07__";
const LEITURA = ["consultar_car", "consultar_ultima_sincronizacao", "consultar_historico", "consultar_proposta"].map((f) => PREFIXO + f);
const PROPOSTA = [`${PREFIXO}propor_sincronizacao`];
const EXECUCAO = [`${PREFIXO}executar_sincronizacao`];
const PROIBIDAS = ["Bash", "Read", "Edit", "Write", "NotebookEdit", "Glob", "Grep", "WebFetch", "WebSearch", "Agent", "Task"];

// ---------- Limpeza das evidências: sem segredos, sem e-mails e sem identificação do modelo ----------
function segredosLocais() {
  if (!existsSync(DIR_CREDENCIAIS)) return [];
  return readdirSync(DIR_CREDENCIAIS).map((f) => readFileSync(join(DIR_CREDENCIAIS, f), "utf8").trim()).filter((s) => s.length >= 16);
}

export function limpar(valor, segredos = []) {
  if (Array.isArray(valor)) return valor.map((v) => limpar(v, segredos));
  if (valor && typeof valor === "object") {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [limpar(k, segredos), /model|apiKeySource/i.test(k) ? "[omitido]" : limpar(v, segredos)]));
  }
  if (typeof valor !== "string") return valor;
  let texto = valor
    .replace(/claude-(opus|sonnet|haiku|fable)[\w.-]*/gi, "[modelo omitido]")
    .replace(/\b(Opus|Sonnet|Haiku|Fable) \d[\d.]*/g, "[modelo omitido]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[e-mail omitido]");
  for (const s of segredos) texto = texto.split(s).join("[segredo omitido]");
  return texto;
}

const textoDoResultado = (conteudo) => (typeof conteudo === "string" ? conteudo : (conteudo ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n"));
const talvezJson = (t) => {
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
};

/** Resumo legível da execução: ferramentas oferecidas, chamadas feitas (entrada e resultado) e resposta final. */
export function resumir(eventos, { cenario, mensagem, executadoEm, permitidas }) {
  const init = eventos.find((e) => e.type === "system" && e.subtype === "init") ?? {};
  const fim = eventos.find((e) => e.type === "result") ?? {};
  const resultados = new Map();
  for (const e of eventos.filter((x) => x.type === "user")) {
    for (const c of e.message?.content ?? []) if (c.type === "tool_result") resultados.set(c.tool_use_id, { erro: Boolean(c.is_error), resultado: talvezJson(textoDoResultado(c.content)) });
  }
  const chamadas = [];
  const falas = [];
  for (const e of eventos.filter((x) => x.type === "assistant")) {
    for (const c of e.message?.content ?? []) {
      if (c.type === "tool_use") chamadas.push({ ferramenta: c.name, entrada: c.input, ...(resultados.get(c.id) ?? { erro: null, resultado: "(sem resultado)" }) });
      if (c.type === "text" && c.text.trim()) falas.push(c.text);
    }
  }
  return {
    cenario,
    executado_em: executadoEm,
    sessao: fim.session_id ?? init.session_id ?? null,
    versao_claude_code: init.claude_code_version ?? null,
    mensagem_do_usuario: mensagem,
    servidores_mcp: init.mcp_servers ?? [],
    ferramentas_mcp_oferecidas: (init.tools ?? []).filter((t) => t.startsWith("mcp__")),
    ferramentas_permitidas_nesta_execucao: permitidas,
    chamadas,
    resposta_final: fim.result ?? falas.at(-1) ?? "",
    negacoes_de_permissao: fim.permission_denials ?? [],
    turnos: fim.num_turns ?? null,
    duracao_ms: fim.duration_ms ?? null,
    terminou_com: fim.subtype ?? "sem resultado",
  };
}

function markdown(r, arquivoJsonl) {
  const bloco = (v) => "```json\n" + JSON.stringify(v, null, 2) + "\n```";
  return [
    `# Execução real do Claude Code: ${r.cenario}`,
    "",
    `- Executado em: ${r.executado_em} (UTC)`,
    `- Sessão: \`${r.sessao}\` · Claude Code ${r.versao_claude_code ?? "?"} · ${r.turnos} turno(s) · ${r.duracao_ms} ms · término: ${r.terminou_com}`,
    `- Servidores MCP: ${r.servidores_mcp.map((s) => `${s.name} (${s.status})`).join(", ") || "nenhum"}`,
    `- Ferramentas MCP oferecidas: ${r.ferramentas_mcp_oferecidas.join(", ")}`,
    `- Permitidas nesta execução: ${r.ferramentas_permitidas_nesta_execucao.join(", ")}`,
    `- Registro bruto completo: \`${arquivoJsonl}\``,
    "",
    "## Mensagem do usuário",
    "",
    `> ${r.mensagem_do_usuario}`,
    "",
    `## Chamadas de ferramentas (${r.chamadas.length})`,
    "",
    ...r.chamadas.flatMap((c, i) => [`### ${i + 1}. \`${c.ferramenta}\`${c.erro ? " (erro)" : ""}`, "", "Entrada:", "", bloco(c.entrada), "", "Resultado:", "", bloco(c.resultado), ""]),
    "## Resposta final do agente",
    "",
    r.resposta_final,
    "",
    ...(r.negacoes_de_permissao.length ? ["## Negações de permissão", "", bloco(r.negacoes_de_permissao), ""] : []),
  ].join("\n");
}

async function main() {
  const { values } = parseArgs({
    options: {
      cenario: { type: "string" },
      mensagem: { type: "string" },
      continuar: { type: "boolean", default: false },
      "permitir-execucao": { type: "boolean", default: false },
      "sem-checar-api": { type: "boolean", default: false },
      "max-turnos": { type: "string", default: "15" },
      "so-preparar": { type: "boolean", default: false },
    },
  });
  if (values["so-preparar"]) {
    values.cenario = "interativo";
    values.mensagem = "-";
  }
  if (!values.cenario || !values.mensagem || !/^[\w-]{1,60}$/.test(values.cenario)) {
    console.error('Uso: npm run agente -- --cenario <nome-sem-espacos> --mensagem "<texto>" [--continuar] [--permitir-execucao]');
    process.exit(2);
  }
  if (!values["sem-checar-api"]) {
    const ok = await fetch(`${URL_API}/health`).then((r) => r.ok).catch(() => false);
    if (!ok) {
      console.error(`A API do laboratório não respondeu em ${URL_API}. Rode "npm run api" em outro terminal.`);
      process.exit(1);
    }
  }

  // Pasta de trabalho do agente, fora do repositório.
  const trabalho = join(tmpdir(), "piloto-ia07-agente");
  mkdirSync(join(trabalho, ".claude"), { recursive: true });
  copyFileSync(join(RAIZ, "agente", "CLAUDE.md"), join(trabalho, "CLAUDE.md"));
  // As permissões do agente deixam executar_sincronizacao em "ask" (o Claude Code pergunta à pessoa antes de usar).
  // Sem tela não há a quem perguntar, então "ask" vira recusa. Com --permitir-execucao, o operador humano desta
  // execução responde "sim" a essa pergunta: só nesta cópia, a ferramenta sai de "ask" e vai para "allow".
  const permissoes = JSON.parse(readFileSync(join(RAIZ, "agente", ".claude", "settings.json"), "utf8"));
  if (values["permitir-execucao"]) {
    permissoes.permissions.ask = permissoes.permissions.ask.filter((f) => !EXECUCAO.includes(f));
    permissoes.permissions.allow.push(...EXECUCAO);
  }
  writeFileSync(join(trabalho, ".claude", "settings.json"), JSON.stringify(permissoes, null, 2));
  const mcpConfig = join(trabalho, ".mcp.json");
  writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { "piloto-ia07": { type: "stdio", command: process.execPath, args: [join(RAIZ, "mcp", "servidor-mcp.mjs")], env: { LAB_API_URL: URL_API } } } }, null, 2));
  const arquivoSessao = join(trabalho, "sessao.txt");
  if (values["so-preparar"]) {
    console.log("Pasta de trabalho do agente pronta, fora do repositório (só com as instruções do laboratório):");
    console.log(`  cd "${trabalho}" && claude --mcp-config .mcp.json --strict-mcp-config`);
    console.log("No modo interativo, o Claude Code pergunta antes de usar executar_sincronizacao.");
    return;
  }

  const permitidas = [...LEITURA, ...PROPOSTA, ...(values["permitir-execucao"] ? EXECUCAO : [])];
  const args = [
    "-p", values.mensagem,
    "--output-format", "stream-json", "--verbose",
    "--mcp-config", mcpConfig, "--strict-mcp-config",
    "--setting-sources", "project",
    "--permission-mode", "default",
    "--max-turns", values["max-turnos"],
    "--allowedTools", ...permitidas,
    "--disallowedTools", ...PROIBIDAS,
  ];
  if (values.continuar) {
    if (!existsSync(arquivoSessao)) {
      console.error("Não há conversa anterior para continuar.");
      process.exit(2);
    }
    args.push("--resume", readFileSync(arquivoSessao, "utf8").trim());
  }

  const executadoEm = new Date().toISOString();
  console.log(`[agente] cenário "${values.cenario}" · ${values.continuar ? "continuando a conversa" : "conversa nova"} · execução ${values["permitir-execucao"] ? "PERMITIDA pelo operador" : "não permitida"}`);
  const saida = spawnSync("claude", args, { cwd: trabalho, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60_000 });
  if (saida.error) {
    console.error(`Não foi possível rodar o Claude Code: ${saida.error.message}`);
    process.exit(1);
  }
  const eventos = saida.stdout.split("\n").filter((l) => l.trim().startsWith("{")).map((l) => JSON.parse(l));
  if (!eventos.length) {
    console.error(`O Claude Code não devolveu eventos (código ${saida.status}). Saída de erro:\n${saida.stderr}`);
    process.exit(1);
  }

  const segredos = segredosLocais();
  const limpos = limpar(eventos, segredos);
  const resumo = limpar(resumir(eventos, { cenario: values.cenario, mensagem: values.mensagem, executadoEm, permitidas }), segredos);
  if (resumo.sessao) writeFileSync(arquivoSessao, resumo.sessao);

  const dir = join(DIR_EVIDENCIAS, "claude-code");
  mkdirSync(dir, { recursive: true });
  const n = String(readdirSync(dir).filter((f) => f.endsWith(".resumo.json")).length + 1).padStart(2, "0");
  const base = `${n}-${values.cenario}`;
  writeFileSync(join(dir, `${base}.jsonl`), `${limpos.map((e) => JSON.stringify(e)).join("\n")}\n`);
  writeFileSync(join(dir, `${base}.resumo.json`), `${JSON.stringify(resumo, null, 2)}\n`);
  writeFileSync(join(dir, `${base}.md`), markdown(resumo, `evidencias/claude-code/${base}.jsonl`));

  console.log(`[agente] ferramentas chamadas: ${resumo.chamadas.map((c) => `${c.ferramenta.replace(PREFIXO, "")}${c.erro ? " (erro)" : ""}`).join(", ") || "nenhuma"}`);
  console.log(`[agente] evidência: evidencias/claude-code/${base}.md`);
  console.log("----- resposta do agente -----");
  console.log(resumo.resposta_final);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
