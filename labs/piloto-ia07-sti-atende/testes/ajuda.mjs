// Apoio dos testes: cada teste sobe uma API própria, numa pasta temporária, com dados fictícios novos e um relógio
// controlado (para testar 24 horas e validade da aprovação sem esperar). Nada toca em dados/estado/ do laboratório.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarApp } from "../api/servidor.mjs";
import { lerRegistros } from "../api/auditoria.mjs";
import { prepararEstado } from "../scripts/preparar.mjs";

process.env.LAB_LOG = "0";

export const MINUTO = 60_000;
export const HORA = 60 * MINUTO;

export class Relogio {
  constructor(inicio = "2026-11-24T12:00:00.000Z") {
    this.t = new Date(inicio).getTime();
  }

  agora = () => new Date(this.t);

  avancar(ms) {
    this.t += ms;
  }
}

async function pedir(url, metodo, caminho, corpo, cabecalhos = {}) {
  const r = await fetch(url + caminho, {
    method: metodo,
    headers: { ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}), ...cabecalhos },
    body: corpo === undefined ? undefined : typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
  const texto = await r.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch {
    json = texto;
  }
  return { status: r.status, corpo: json };
}

export async function subirLaboratorio({ relogio = new Relogio() } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "piloto-ia07-teste-"));
  const dirEstado = join(dir, "estado");
  const dirCredenciais = join(dir, "credenciais");
  const credenciais = prepararEstado({ dirEstado, dirCredenciais, agora: relogio.agora() });
  const app = criarApp({ dirEstado, dirEvidencias: join(dir, "evidencias"), agora: relogio.agora });
  await new Promise((r) => app.servidor.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${app.servidor.address().port}`;
  const caminho = (nome) => join(dirEstado, `${nome}.json`);

  return {
    url, dir, dirEstado, dirCredenciais, credenciais, relogio, app,
    agente: (metodo, rota, corpo, extra = {}) => pedir(url, metodo, rota, corpo, { Authorization: `Bearer ${credenciais.token}`, ...extra }),
    aprovador: (metodo, rota, corpo, id = "aprov-sti-01", chave = credenciais.chaves[id]) =>
      pedir(url, metodo, rota, corpo, { "X-Aprovador-Id": id, "X-Aprovador-Chave": chave ?? "" }),
    anonimo: (metodo, rota, corpo, cabecalhos) => pedir(url, metodo, rota, corpo, cabecalhos),
    lerJson: (nome) => JSON.parse(readFileSync(caminho(nome), "utf8")),
    gravarJson: (nome, dados) => writeFileSync(caminho(nome), JSON.stringify(dados, null, 2)),
    textoDe: (nome) => readFileSync(caminho(nome), "utf8"),
    auditoria: () => lerRegistros(join(dirEstado, "auditoria.jsonl")),
    arquivoAuditoria: join(dirEstado, "auditoria.jsonl"),
    async fechar() {
      app.servidor.closeAllConnections();
      await new Promise((r) => app.servidor.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Atalho: proposta criada pelo agente e (opcionalmente) decidida pelo aprovador autorizado. */
export async function propostaPara(lab, numero, decisao) {
  const criada = await lab.agente("POST", "/api/propostas", { numero, justificativa: "Teste automático" });
  const proposta = criada.corpo.proposta;
  let aprovacao = null;
  if (decisao) {
    const r = await lab.aprovador("POST", "/api/aprovacoes", { proposta_id: proposta.id, decisao, motivo: decisao === "rejeitada" ? "Teste de rejeição" : "Teste de aprovação" });
    aprovacao = r.corpo.aprovacao;
  }
  return { proposta, aprovacao, pedido: { proposta_id: proposta.id, numero: proposta.numero, hash_acao: proposta.hash_acao } };
}
