import { normalizar } from "../roteamento.ts";

/**
 * Nomes dos analistas não vão ao modelo de IA (minimização, LGPD): nas perguntas da Inteligência, cada analista vira
 * um apelido ("Analista A") no texto e nas listas enviadas, e o código troca de volta na resposta. Puro e testado.
 */

export interface Analista {
  id: string;
  nome: string;
}

export interface Apelidos {
  /** Os analistas com o apelido no lugar do nome (para as listas enviadas à IA). */
  analistas: Analista[];
  /** Pergunta com os nomes trocados pelos apelidos. */
  pergunta: string;
  /** Apelido → nome verdadeiro. */
  deVolta: (nomes: string[]) => string[];
}

const VARIANTES: Record<string, string> = { a: "[aáàâãä]", e: "[eéèêë]", i: "[iíìîï]", o: "[oóòôõö]", u: "[uúùûü]", c: "[cç]" };
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tolerante = (texto: string) =>
  normalizar(texto)
    .split("")
    .map((ch) => VARIANTES[ch] ?? (ch === " " ? "\\s+" : escapar(ch)))
    .join("");

/** "Analista A" ... "Analista Z", depois "Analista AA"... */
export function apelido(i: number): string {
  let s = "";
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `Analista ${s}`;
}

export function apelidarAnalistas(pergunta: string, analistas: Analista[]): Apelidos {
  const lista = analistas.map((a, i) => ({ ...a, apelido: apelido(i) }));
  let texto = pergunta;
  // Nome completo primeiro; depois o primeiro nome (o primeiro analista com esse nome, como faz resolverPergunta).
  const trocas: { padrao: string; apelido: string }[] = [
    ...lista.map((a) => ({ padrao: a.nome, apelido: a.apelido })),
    ...lista.map((a) => ({ padrao: a.nome.trim().split(/\s+/)[0] ?? "", apelido: a.apelido })),
  ].filter((t) => normalizar(t.padrao).length >= 3);
  for (const t of trocas) texto = texto.replace(new RegExp(`(?<![\\p{L}\\p{N}])${tolerante(t.padrao)}(?![\\p{L}\\p{N}])`, "giu"), t.apelido);
  return {
    analistas: lista.map((a) => ({ id: a.id, nome: a.apelido })),
    pergunta: texto,
    deVolta: (nomes) => nomes.map((n) => lista.find((a) => a.apelido === n)?.nome ?? n),
  };
}
