// Comando administrativo do APROVADOR HUMANO (separado do agente: usa a chave pessoal do aprovador, que o agente não tem).
//
//   npm run aprovar -- listar
//   npm run aprovar -- ver PROP-0001
//   npm run aprovar -- aprovar PROP-0001 [--motivo "texto"]
//   npm run aprovar -- rejeitar PROP-0001 --motivo "texto"
//
// Opções: --aprovador <id> (padrão: aprov-sti-01) e --sim (não pede a confirmação digitada; para roteiros).
// A chave do aprovador vem da variável LAB_APROVADOR_CHAVE ou é pedida no terminal (sem aparecer na tela).
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { URL_API } from "../api/caminhos.mjs";

function perguntar(texto, oculto = false) {
  return new Promise((resolver) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (oculto) {
      // Não ecoa o que é digitado (a chave não aparece na tela).
      rl._writeToOutput = (s) => {
        if (s.includes(texto)) rl.output.write(texto);
      };
    }
    rl.question(texto, (resposta) => {
      rl.close();
      if (oculto) process.stdout.write("\n");
      resolver(resposta.trim());
    });
  });
}

async function chamar(credenciais, metodo, caminho, corpo) {
  let r;
  try {
    r = await fetch(URL_API + caminho, {
      method: metodo,
      headers: { "X-Aprovador-Id": credenciais.id, "X-Aprovador-Chave": credenciais.chave, "X-Canal": "comando", ...(corpo ? { "Content-Type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new Error(`A API do laboratório não respondeu em ${URL_API}. Rode "npm run api".`);
  }
  const json = await r.json();
  if (!r.ok) {
    const motivos = (json.erro?.motivos ?? []).map((m) => `\n  - ${m.mensagem}`).join("");
    throw new Error(`${json.erro?.mensagem ?? `Erro ${r.status}`}${motivos}`);
  }
  return json;
}

function mostrar(p) {
  const linhas = [
    `Proposta ${p.id}  [${p.status}]  executada: ${p.executada ? "sim" : "não"}`,
    `  Ação: sincronizar ${p.acao.numero} (versão ${p.acao.versao_cadastro} -> ${p.acao.versao_cadastro + 1})`,
    `  Alterações: ${p.alteracoes.map((a) => `${a.id} (${a.descricao})`).join("; ")}`,
    `  Justificativa (escrita pelo agente): ${p.justificativa}`,
    "  Riscos:",
    ...p.riscos.map((r) => `    - ${r}`),
    `  Impressão digital da ação: ${p.hash_acao}`,
    `  Criada por ${p.criada_por} em ${p.criada_em}`,
  ];
  if (p.decisao) linhas.push(`  Decisão: ${p.decisao.decisao} por ${p.decisao.aprovador_nome} em ${p.decisao.decidida_em}${p.decisao.expira_em ? `, vale até ${p.decisao.expira_em}` : ""}${p.decisao.utilizada ? " (já utilizada)" : ""}`);
  console.log(linhas.join("\n"));
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { aprovador: { type: "string", default: "aprov-sti-01" }, motivo: { type: "string" }, sim: { type: "boolean", default: false } },
  });
  const [comando, propostaId] = positionals;
  if (!["listar", "ver", "aprovar", "rejeitar"].includes(comando) || (comando !== "listar" && !/^PROP-\d{4}$/.test(propostaId ?? ""))) {
    console.error("Uso: npm run aprovar -- listar | ver PROP-0001 | aprovar PROP-0001 [--motivo texto] | rejeitar PROP-0001 --motivo texto");
    process.exit(2);
  }
  let chave = process.env.LAB_APROVADOR_CHAVE;
  if (!chave) {
    if (!process.stdin.isTTY) throw new Error("Informe a chave do aprovador (LAB_APROVADOR_CHAVE) ou rode num terminal interativo.");
    chave = await perguntar(`Chave do aprovador ${values.aprovador}: `, true);
  }
  const credenciais = { id: values.aprovador, chave };
  const resumo = await chamar(credenciais, "GET", "/api/painel/resumo");
  console.log(`Aprovador: ${resumo.aprovador.nome} (${resumo.aprovador.id})  |  dados fictícios do laboratório\n`);

  if (comando === "listar") {
    if (!resumo.propostas.length) console.log("Nenhuma proposta.");
    for (const p of resumo.propostas) console.log(`${p.id}  ${p.acao.numero}  ${p.status.padEnd(22)} criada em ${p.criada_em}`);
    return;
  }
  const proposta = resumo.propostas.find((p) => p.id === propostaId);
  if (!proposta) throw new Error(`Proposta ${propostaId} não encontrada.`);
  mostrar(proposta);
  if (comando === "ver") return;

  const decisao = comando === "aprovar" ? "aprovada" : "rejeitada";
  if (!values.sim) {
    if (!process.stdin.isTTY) throw new Error("Confirmação necessária: rode num terminal interativo ou use --sim.");
    const palavra = comando.toUpperCase();
    const ok = await perguntar(`\nPara confirmar, digite ${palavra}: `);
    if (ok !== palavra) {
      console.log("Cancelado. Nenhuma decisão foi registrada.");
      return;
    }
  }
  const r = await chamar(credenciais, "POST", "/api/aprovacoes", { proposta_id: propostaId, decisao, motivo: values.motivo ?? "" });
  const a = r.aprovacao;
  console.log(`\nDecisão registrada: ${a.id}  ${a.decisao.toUpperCase()} por ${a.aprovador_nome} em ${a.decidida_em}`);
  if (a.decisao === "aprovada") {
    console.log(`Vale para UMA execução desta ação (${a.hash_acao.slice(0, 19)}...) até ${a.expira_em}.`);
    console.log("Nada foi executado. A execução ainda passa por nova conferência na API.");
  } else {
    console.log("Nada foi executado, e nada poderá ser executado com esta proposta.");
  }
}

main().catch((e) => {
  console.error(`Não foi possível concluir: ${e.message}`);
  process.exit(1);
});
