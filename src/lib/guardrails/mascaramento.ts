/**
 * Mascaramento de dados pessoais e sensíveis (Decisão 5 da Sprint 24). Puro e determinístico: roda antes de qualquer
 * chamada de IA e antes de qualquer registro de observabilidade (rastro, eventos).
 *
 * - `mascarar`: tudo (CPF, CNPJ, CAR, e-mail, telefone, CEP, endereço com número, senhas, tokens e chaves).
 * - `mascararCredenciais`: só senhas, tokens e chaves. É o que vale para o texto que o atendimento guarda: dado
 *   pessoal pode seguir no chamado (fluxo interno autorizado), credencial nunca.
 *
 * Limite conhecido: padrões de texto não reconhecem tudo (nomes de pessoas, endereços por extenso sem número). Na
 * dúvida, mascara. RP, protocolo (INC-123) e códigos de erro não entram nos padrões.
 */

export type TipoDado = "CPF" | "CNPJ" | "CAR" | "EMAIL" | "TELEFONE" | "CEP" | "ENDERECO" | "SENHA" | "TOKEN";

export const marcador = (t: TipoDado) => `[${t}]`;

export interface ResultadoMascaramento {
  texto: string;
  /** Quantas ocorrências de cada tipo foram mascaradas (sem os valores). */
  ocorrencias: Partial<Record<TipoDado, number>>;
  total: number;
}

type Troca = (trecho: string, ...grupos: string[]) => string | null;

interface Padrao {
  tipo: TipoDado;
  re: RegExp;
  /** Devolve o texto que substitui o trecho, ou null para manter o trecho (não é o dado procurado). */
  trocar?: Troca;
}

const so = (s: string) => s.replace(/\D/g, "");

function cpfValido(digitos: string): boolean {
  if (!/^\d{11}$/.test(digitos) || /^(\d)\1{10}$/.test(digitos)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(digitos[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(digitos[9]) && dv(10) === Number(digitos[10]);
}

function cnpjValido(digitos: string): boolean {
  if (!/^\d{14}$/.test(digitos) || /^(\d)\1{13}$/.test(digitos)) return false;
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + p * Number(digitos[i]), 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(digitos[12]) && calc(13) === Number(digitos[13]);
}

/** Parece segredo: tem número ou símbolo (evita mascarar "senha expirada", "senha e login"). */
const pareceSegredo = (v: string) => /[\d!@#$%^&*_+=?.-]/.test(v) && v.length >= 3;

// Senhas, tokens e chaves: vão primeiro (podem conter números que outros padrões pegariam).
const CREDENCIAIS: Padrao[] = [
  { tipo: "TOKEN", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g },
  { tipo: "TOKEN", re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
  { tipo: "TOKEN", re: /\bAIza[0-9A-Za-z_-]{30,}/g },
  { tipo: "TOKEN", re: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g },
  { tipo: "TOKEN", re: /\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{10,}/g },
  { tipo: "TOKEN", re: /\bAKIA[0-9A-Z]{16}\b/g },
  { tipo: "TOKEN", re: /\bsk-[A-Za-z0-9_-]{16,}/g },
  { tipo: "TOKEN", re: /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/-]{12,}=*/gi, trocar: (_t, tipo) => `${tipo} ${marcador("TOKEN")}` },
  {
    tipo: "SENHA",
    // "senha: X", "senha = X", "a senha é X", "minha senha nova é X", "senha 123456", "password: X", "token: X",
    // "chave de API: X". Sem ":" ou "=", o valor só é mascarado se parecer segredo (tem número ou símbolo).
    re: /\b(senha|password|passwd|pwd|token|api[ _-]?key|secret|segredo|chave\s+(?:de|da)\s+(?:api|acesso))((?:\s+(?:do|da|de|dele|dela|nova|atual|antiga|provis[oó]ria|tempor[aá]ria|[A-Za-zÀ-ú]{2,12})){0,2}?)(\s*[:=]\s*|\s+(?:é|eh|e|era|ficou|seria)\s+|\s+(?=[^\s"”'’,;]*\d))["“'‘]?(?!\[[A-Z]+\])([^\s"”'’,;]+)/gi,
    trocar: (_t, chave, meio, sep, valor) => (/[:=]/.test(sep) || pareceSegredo(valor) ? `${chave}${meio}${sep}${marcador("SENHA")}` : null),
  },
  // Sequência longa de letras e números (chaves e tokens sem prefixo conhecido).
  // Fora: número do CAR e identificadores no formato UUID (não são segredo e são úteis no chamado).
  {
    tipo: "TOKEN",
    re: /(?<![A-Za-z0-9_-])(?![A-Za-z]{2}-\d{7}-)(?![0-9a-fA-F]{8}-[0-9a-fA-F]{4}-)(?=[A-Za-z0-9_-]{32,})(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{32,}/g,
  },
];

const PESSOAIS: Padrao[] = [
  { tipo: "EMAIL", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  // Número do CAR (padrão do SICAR: UF-código do município-32 caracteres). O formato oficial ainda é decisão pendente
  // (Sprint 15): o padrão é conservador e também aceita os grupos separados por ponto.
  { tipo: "CAR", re: /\b[A-Za-z]{2}-\d{7}-[0-9A-Fa-f]{4}(?:\.?[0-9A-Fa-f]{2,4}){3,8}/g },
  // Telefone com rótulo ("whats 659...") vem antes do CPF: um celular pode passar no dígito verificador do CPF.
  {
    tipo: "TELEFONE",
    re: /\b(tel|telefone|celular|cel|whats(?:app)?|fone|contato)(\s*:?\s*)(\+?[\d\s().-]{8,18}\d)/gi,
    trocar: (_t, rotulo, sep, numero) => (so(numero).length >= 8 ? `${rotulo}${sep}${marcador("TELEFONE")}` : null),
  },  { tipo: "CNPJ", re: /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g },
  { tipo: "CNPJ", re: /\b\d{14}\b/g, trocar: (t) => (cnpjValido(t) ? marcador("CNPJ") : null) },
  { tipo: "CPF", re: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{9}-\d{2}\b/g },
  { tipo: "CPF", re: /\b\d{11}\b/g, trocar: (t) => (cpfValido(t) ? marcador("CPF") : null) },
  // CPF com espaços no lugar dos pontos ("529 982 247 25"): só com dígito verificador válido.
  { tipo: "CPF", re: /\b\d{3}\s\d{3}\s\d{3}\s?-?\s?\d{2}\b/g, trocar: (t) => (cpfValido(so(t)) ? marcador("CPF") : null) },
  { tipo: "CEP", re: /\b\d{5}-\d{3}\b/g },
  { tipo: "CEP", re: /\b(cep)(\s*:?\s*)\d{8}\b/gi, trocar: (_t, rotulo, sep) => `${rotulo}${sep}${marcador("CEP")}` },
  // Telefone com DDD (entre parênteses ou seguido de espaço/hífen) ou com o hífen no meio.
  { tipo: "TELEFONE", re: /(?:\+55[\s-]?)?(?:\(\d{2}\)\s?|\b\d{2}[\s-])9?\d{4}[-\s.]?\d{4}\b/g },
  { tipo: "TELEFONE", re: /\b9?\d{4}-\d{4}\b/g, trocar: (t) => (/^(19|20)\d{2}-(19|20)\d{2}$/.test(t) ? null : marcador("TELEFONE")) },

  { tipo: "TELEFONE", re: /\b\d{11}\b/g, trocar: (t) => (/^\d{2}9\d{8}$/.test(t) ? marcador("TELEFONE") : null) },
  {
    tipo: "ENDERECO",
    re: /\b(?:rua|r\.|avenida|av\.?|travessa|tv\.|alameda|al\.|rodovia|estrada|pra[çc]a|quadra|qd\.?)\s+[^\n,;:]{2,60}?,?\s*(?:n[ºo°.]?\s*)?\d{1,5}\b/gi,
  },
];

function aplicar(texto: string, padroes: Padrao[], ocorrencias: Partial<Record<TipoDado, number>>): string {
  let t = texto;
  for (const p of padroes) {
    t = t.replace(p.re, (trecho: string, ...resto: unknown[]) => {
      const grupos = resto.filter((x): x is string => typeof x === "string" || x === undefined).map((x) => x ?? "");
      const novo = p.trocar ? p.trocar(trecho, ...grupos) : marcador(p.tipo);
      if (novo === null) return trecho;
      ocorrencias[p.tipo] = (ocorrencias[p.tipo] ?? 0) + 1;
      return novo;
    });
  }
  return t;
}

const somar = (o: Partial<Record<TipoDado, number>>) => Object.values(o).reduce((s, n) => s + (n ?? 0), 0);

/** Mascara tudo: é o texto que pode ir à IA e aos registros. Idempotente (mascarar de novo não muda nada). */
export function mascarar(texto: string): ResultadoMascaramento {
  const ocorrencias: Partial<Record<TipoDado, number>> = {};
  const t = aplicar(aplicar(texto, CREDENCIAIS, ocorrencias), PESSOAIS, ocorrencias);
  return { texto: t, ocorrencias, total: somar(ocorrencias) };
}

/** Só senhas, tokens e chaves (o texto que o atendimento guarda e que pode ir ao chamado). */
export function mascararCredenciais(texto: string): ResultadoMascaramento {
  const ocorrencias: Partial<Record<TipoDado, number>> = {};
  const t = aplicar(texto, CREDENCIAIS, ocorrencias);
  return { texto: t, ocorrencias, total: somar(ocorrencias) };
}

/** Mascara todas as strings de um objeto (resposta do modelo, detalhe de registro). Devolve o total mascarado. */
export function mascararObjeto<T>(valor: T): { valor: T; ocorrencias: Partial<Record<TipoDado, number>>; total: number } {
  const ocorrencias: Partial<Record<TipoDado, number>> = {};
  const visitar = (v: unknown): unknown => {
    if (typeof v === "string") {
      const r = mascarar(v);
      for (const [k, n] of Object.entries(r.ocorrencias)) ocorrencias[k as TipoDado] = (ocorrencias[k as TipoDado] ?? 0) + (n ?? 0);
      return r.texto;
    }
    if (Array.isArray(v)) return v.map(visitar);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, visitar(x)]));
    return v;
  };
  const resultado = visitar(valor) as T;
  return { valor: resultado, ocorrencias, total: somar(ocorrencias) };
}

/** O texto tem algum marcador de mascaramento? (ex.: a mensagem de erro copiada pela IA não vale se tiver) */
export const temMarcador = (texto: string) => /\[(CPF|CNPJ|CAR|EMAIL|TELEFONE|CEP|ENDERECO|SENHA|TOKEN)\]/.test(texto);
