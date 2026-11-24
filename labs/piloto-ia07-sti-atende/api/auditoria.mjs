// Trilha de auditoria: um arquivo JSONL em que cada linha só é acrescentada, nunca alterada.
// Cada registro guarda a impressão digital do anterior (encadeamento): mudar ou apagar uma linha quebra a cadeia,
// e "npm run auditoria:verificar" aponta onde. Nenhum registro contém chave, token ou senha (semSegredos).
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { canonico } from "./regras.mjs";
import { semSegredos } from "./credenciais.mjs";

export const TIPOS = ["consulta", "proposta", "decisao", "tentativa_execucao", "execucao", "bloqueio", "erro", "acesso_negado"];
const INICIO = "inicio";

const hashDe = (registro) => createHash("sha256").update(canonico(registro)).digest("hex");

export function lerRegistros(arquivo) {
  if (!existsSync(arquivo)) return [];
  return readFileSync(arquivo, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

/** Confere a cadeia inteira. { ok, total, problema? } */
export function verificarCadeia(arquivo) {
  let anterior = INICIO;
  const registros = (() => {
    try {
      return lerRegistros(arquivo);
    } catch (e) {
      return e;
    }
  })();
  if (registros instanceof Error) return { ok: false, total: 0, problema: `Linha que não é JSON válido: ${registros.message}` };
  for (const [i, r] of registros.entries()) {
    const { hash, ...resto } = r;
    if (r.seq !== i + 1) return { ok: false, total: registros.length, problema: `Registro ${i + 1}: sequência ${r.seq} fora de ordem (linha apagada ou inserida).` };
    if (r.hash_anterior !== anterior) return { ok: false, total: registros.length, problema: `Registro ${r.seq}: não aponta para o registro anterior.` };
    if (hashDe(resto) !== hash) return { ok: false, total: registros.length, problema: `Registro ${r.seq}: conteúdo alterado depois de gravado.` };
    anterior = hash;
  }
  return { ok: true, total: registros.length };
}

export class Auditoria {
  #arquivo;
  #agora;
  #seq;
  #ultimo;

  constructor(arquivo, agora) {
    this.#arquivo = arquivo;
    this.#agora = agora;
    if (!existsSync(arquivo)) writeFileSync(arquivo, "");
    const registros = lerRegistros(arquivo);
    this.#seq = registros.length;
    this.#ultimo = registros.at(-1)?.hash ?? INICIO;
  }

  get arquivo() {
    return this.#arquivo;
  }

  /** Grava um evento. `tipo` precisa ser um dos TIPOS. Devolve o registro gravado. */
  registrar(tipo, dados = {}) {
    if (!TIPOS.includes(tipo)) throw new Error(`Tipo de auditoria desconhecido: ${tipo}`);
    // Ida e volta pelo JSON: remove campos "undefined", para o hash calculado agora ser o mesmo da leitura do arquivo.
    const corpo = JSON.parse(JSON.stringify({ seq: this.#seq + 1, em: this.#agora().toISOString(), tipo, ...semSegredos(dados), hash_anterior: this.#ultimo }));
    const registro = { ...corpo, hash: hashDe(corpo) };
    appendFileSync(this.#arquivo, `${JSON.stringify(registro)}\n`);
    this.#seq += 1;
    this.#ultimo = registro.hash;
    return registro;
  }

  ler({ limite = 500 } = {}) {
    return lerRegistros(this.#arquivo).slice(-limite);
  }
}
