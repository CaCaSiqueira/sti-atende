/**
 * Mascaramento de dados pessoais e sensíveis (Decisão 5 da Sprint 24). Puro e determinístico: roda antes de qualquer
 * chamada de IA e antes de qualquer registro de observabilidade (rastro, eventos).
 *
 * - `mascarar`: tudo. CPF, CNPJ, CAR, e-mail (também escrito "arroba"), telefone, CEP, endereço (com e sem número),
 *   nomes de pessoas (por pistas como "meu nome é" e por uma lista de prenomes comuns seguidos de sobrenome), RG, CNH,
 *   matrícula, IP, servidor interno, senhas, tokens, chaves e cadeias de conexão; CPF, CNPJ e celular escritos com
 *   separadores fora do comum.
 * - `mascararCredenciais`: só senhas, tokens e chaves. É o que vale para o texto que o atendimento guarda: dado
 *   pessoal pode seguir no chamado (fluxo interno autorizado), credencial nunca.
 *
 * Limite conhecido: padrões de texto não reconhecem tudo. Nomes fora da lista e sem pista, apelidos, nomes em
 * minúsculas sem pista e descrições que identificam alguém sem dado explícito passam. Na dúvida, mascara, e o
 * texto com sinais de dado real não vai a provedor externo (política 1.1). RP, protocolo (INC-123) e códigos de erro
 * não entram nos padrões.
 */

export type TipoDado =
  | "CPF"
  | "CNPJ"
  | "CAR"
  | "EMAIL"
  | "TELEFONE"
  | "CEP"
  | "ENDERECO"
  | "NOME"
  | "RG"
  | "CNH"
  | "MATRICULA"
  | "IP"
  | "HOST_INTERNO"
  | "SENHA"
  | "TOKEN";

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
  // Cadeias de conexão a banco ou fila trazem usuário e senha.
  { tipo: "TOKEN", re: /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|amqp|sqlserver|oracle|jdbc:[a-z]+):\/\/\S+/gi },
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

// Prenomes comuns no Brasil (lista curta e conservadora; fora dela, só com pista como "meu nome é").
const PRENOMES = `Ana Maria José Jose João Joao Antônio Antonio Francisco Francisca Carlos Paulo Pedro Lucas Luiz Luis Marcos Luciana
  Fernanda Patrícia Patricia Juliana Adriana Márcia Marcia Aline Camila Bruna Bruno Gabriel Gabriela Rafael Rafaela Daniel
  Daniela Marcelo Rodrigo Eduardo Felipe Gustavo Ricardo Fernando Fábio Fabio Sérgio Sergio Jorge Roberto Sandra Simone
  Vanessa Larissa Letícia Leticia Beatriz Carla Cláudia Claudia Cristina Débora Debora Elaine Eliane Fabiana Helena Isabela
  Isabel Jéssica Jessica Joana Júlia Julia Karina Kátia Katia Laura Lúcia Lucia Mariana Michele Mônica Monica Natália Natalia
  Priscila Raquel Regina Renata Rita Sílvia Silvia Sônia Sonia Tatiana Thaís Thais Vera Viviane Alexandre André Andre
  Anderson Caio César Cesar Diego Douglas Edson Fabrício Flávio Guilherme Gilberto Henrique Hugo Igor Jefferson Júlio Julio
  Leandro Leonardo Mateus Matheus Maurício Mauricio Miguel Murilo Nelson Otávio Renato Rogério Samuel Thiago Tiago Vinícius
  Vinicius Vítor Vitor Victor Wagner Wesley William Carina Cecília Joaquim Benedito Raimundo Sebastião Manoel Manuel Geraldo
  Luzia Aparecida Antônia Terezinha Rosana Rosângela Valdir Valéria Wilson Elisa Eliana Eduarda Heloísa Lorena Sofia Alice`
  .split(/\s+/)
  .filter(Boolean);
const MAIUSCULA = "A-ZÁÉÍÓÚÂÊÔÃÕÇ";
const SOBRENOME = `(?:\\s+(?:d[aeo]s?\\s+|e\\s+)?[${MAIUSCULA}][\\p{Ll}'-]+)`;
const NOME_DA_LISTA = new RegExp(`(?<![\\p{L}])(?:${PRENOMES.join("|")})${SOBRENOME}{1,4}(?![\\p{L}])`, "gu");
// Palavras em que um nome termina (o que vem depois não é nome).
const FIM_DO_NOME = new Set(
  `e que quando onde no na nos nas em ao aos à às o a os as um uma do da dos das de para pra por porque pois mas com sem
  aqui ali lá la aí ai hoje ontem agora já ja desde também tambem perto junto próximo proximo atrás atras frente lado
  está esta estão estao estou é eh era foi vai vou não nao sim tem têm fica ficou sou meu minha seu sua`.split(/\s+/),
);
/** Pega os tokens de nome logo depois da pista ("meu nome é ..."): até 5 palavras, parando nas de ligação da frase. */
function nomeDepoisDaPista(resto: string, exigeMaiuscula: boolean, particulaNoInicio = false): string | null {
  const tokens = resto.split(/\s+/);
  const nome: string[] = [];
  for (let i = 0; i < tokens.length && nome.length < 6; i++) {
    const t = tokens[i].replace(/[.,;:!?)]+$/, "");
    const minuscula = t.toLowerCase();
    if (!/^[\p{L}'-]+$/u.test(t)) break;
    const particula = /^(d[aeo]s?)$/.test(minuscula) && (nome.length > 0 || particulaNoInicio) && i + 1 < tokens.length;
    if (!particula && FIM_DO_NOME.has(minuscula)) break;
    if (exigeMaiuscula && !particula && !new RegExp(`^[${MAIUSCULA}]`).test(t)) break;
    nome.push(t);
    if (t !== tokens[i]) break; // a pontuação encerra o nome
  }
  while (nome.length && /^(d[aeo]s?)$/i.test(nome[nome.length - 1])) nome.pop();
  if (nome.length && nome.every((t) => /^(d[aeo]s?)$/i.test(t))) return null;
  return nome.length ? nome.join(" ") : null;
}
/** Dígitos com separadores fora do comum ("529-982-247-25", "11 222 333 0001 81", "65 9 9999 1234"). */
function porDigitos(trecho: string): string | null {
  const d = so(trecho);
  if (d.length === 11 && cpfValido(d)) return marcador("CPF");
  if (d.length === 14 && cnpjValido(d)) return marcador("CNPJ");
  if (d.length === 11 && /^[1-9][1-9]9\d{8}$/.test(d) && /\D/.test(trecho)) return marcador("TELEFONE");
  return null;
}

const PESSOAIS: Padrao[] = [
  { tipo: "EMAIL", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  // E-mail escrito por extenso: "fulano arroba example ponto com", "fulano (at) example (dot) com".
  { tipo: "EMAIL", re: /\b[\w.+-]+\s*(?:\(at\)|\[at\]|\s+arroba\s+)\s*[\w-]+(?:\s*(?:\(dot\)|\[dot\]|\.|\s+ponto\s+)\s*[\w-]+)+/gi },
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
  // CPF, CNPJ e celular com separadores fora do comum (só com dígito verificador válido ou formato de celular).
  { tipo: "CPF", re: /(?<![\d\p{L}])\d(?:[\s.\-/]{1,2}\d|\d){9,15}(?![\d\p{L}])/gu, trocar: (t) => porDigitos(t) },
  // Documentos e identificação funcional.
  { tipo: "RG", re: /\b(rg|r\.g\.|identidade)((?:\s+n[ºo°.]?)?\s*:?\s*)[\dxX][\d.\-xX]{4,13}\b/gi, trocar: (_t, r, sep) => `${r}${sep}${marcador("RG")}` },
  { tipo: "CNH", re: /\b(cnh|carteira de motorista)((?:\s+n[ºo°.]?)?\s*:?\s*)\d{9,11}\b/gi, trocar: (_t, r, sep) => `${r}${sep}${marcador("CNH")}` },
  {
    tipo: "MATRICULA",
    re: /\b(matr[ií]cula|matr\.)((?:\s+funcional)?\s*(?:n[ºo°.]?\s*)?:?\s*)\d{3,12}(?:-\d)?\b/gi,
    trocar: (_t, r, sep) => `${r}${sep}${marcador("MATRICULA")}`,
  },
  // Infraestrutura interna: endereço IP, servidor ou pasta de rede interna.
  { tipo: "IP", re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g },
  { tipo: "HOST_INTERNO", re: /\\\\[\w.-]+\\[^\s]*|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:local|lan|intra|intranet|corp|internal)\b/gi },
  {
    tipo: "ENDERECO",
    re: /\b(?:rua|r\.|avenida|av\.?|travessa|tv\.|alameda|al\.|rodovia|estrada|pra[çc]a|quadra|qd\.?)\s+[^\n,;:]{2,60}?,?\s*(?:n[ºo°.]?\s*)?\d{1,5}\b/gi,
  },
  // Endereço sem número: o tipo de logradouro e até 4 palavras, parando nas de ligação da frase.
  {
    tipo: "ENDERECO",
    re: /(?<![\p{L}])(rua|avenida|av\.|travessa|alameda|rodovia|estrada|pra[çc]a|bairro|loteamento|condom[ií]nio|residencial)\s+([\p{L}\d.º°'-]+(?:\s+[\p{L}\d.º°'-]+){0,3})/giu,
    trocar: (_t, _tipo, resto) => {
      const nome = nomeDepoisDaPista(resto, false, true);
      return nome ? marcador("ENDERECO") + resto.slice(nome.length) : null;
    },
  },
  // Propriedade rural ou localidade com nome próprio: "Fazenda Boa Esperança", "Sítio Santa Clara".
  {
    tipo: "ENDERECO",
    re: new RegExp(`(?<![\\p{L}])(?:[Ff]azenda|[Ss][íi]tio|[Cc]h[áa]cara|[Aa]ssentamento|[Cc]omunidade|[Dd]istrito|[Gg]leba|[Ee]st[âa]ncia)(?:\\s+(?:d[aeo]s?\\s+)?[${MAIUSCULA}][\\p{Ll}'-]+){1,4}`, "gu"),
  },
  // Nomes de pessoas: por pista na frase ("meu nome é", "me chamo", "falei com", "Sr.") ou da lista de prenomes.
  {
    tipo: "NOME",
    re: /(?<![\p{L}])((?:meu nome (?:é|e)|me chamo|nome(?: completo)?:|(?:falei|falar|conversei|liguei|atendido|atendida|atendimento) com|(?:sr|sra|srta|dr|dra)\.?)\s+(?:(?:o|a)\s+)?)([^\n]{1,80})/giu,
    trocar: (_t, pista, resto) => {
      const exige = /^(?:sr|sra|srta|dr|dra)/i.test(pista) || /com\s*$/i.test(pista.trim()) || /com\s+(?:o|a)\s*$/i.test(pista);
      const nome = nomeDepoisDaPista(resto, exige);
      return nome ? `${pista}${marcador("NOME")}${resto.slice(nome.length)}` : null;
    },
  },
  {
    tipo: "NOME",
    re: new RegExp(`(?<![\\p{L}])((?:[Ee]u )?[Ss]ou (?:o|a)\\s+)([${MAIUSCULA}][^\\n]{0,80})`, "gu"),
    trocar: (_t, pista, resto) => {
      const nome = nomeDepoisDaPista(resto, true);
      return nome ? `${pista}${marcador("NOME")}${resto.slice(nome.length)}` : null;
    },
  },
  { tipo: "NOME", re: NOME_DA_LISTA },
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
export const temMarcador = (texto: string) => /\[(CPF|CNPJ|CAR|EMAIL|TELEFONE|CEP|ENDERECO|NOME|RG|CNH|MATRICULA|IP|HOST_INTERNO|SENHA|TOKEN)\]/.test(texto);
