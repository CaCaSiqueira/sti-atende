import type { Prioridade, Setor } from "../types/chamado";
import type { Perfil } from "./perfil";
import { normalizar, type Intencao } from "./roteamento.ts";

/**
 * Catálogo de serviços: o que o agente reconhece (sistemas, equipamento, rede), com nomes, sinônimos e
 * expressões populares, a pergunta de esclarecimento, os dados obrigatórios, as ações, a integração,
 * o responsável e a prioridade (SLA). A STI edita pela tela Catálogo de Serviços (tabela catalogo_servicos).
 * Funções puras: usadas pelo chat, pelo "Testar a orquestração", pela tela do catálogo e pelos testes.
 */

export type IntencaoServico = Exclude<Intencao, "desconhecido">;
export type DadoObrigatorio = "rp" | "numero_car";
export type AcaoCatalogo = "abrir_chamado" | "solicitar_sincronizacao_car" | "falar_com_analista_car";
export type Integracao = "nenhuma" | "car" | "siga";

export interface Servico {
  /** Código fixo (ex.: "siga-licenciamento"). Gerado a partir do nome na criação. */
  id: string;
  nome: string;
  /** Sistema principal, quando este é um módulo (ex.: os módulos do SIGA). Um nível só. */
  grupo: string | null;
  intencao: IntencaoServico;
  sinonimos: string[];
  /** Como o usuário fala, sem citar o nome (ex.: "emitir licença"). */
  expressoes: string[];
  /** Pergunta feita quando falta informação (ex.: no sistema principal, qual é o módulo). */
  pergunta: string | null;
  dadosObrigatorios: DadoObrigatorio[];
  acoes: AcaoCatalogo[];
  integracao: Integracao;
  /** Responsável: setor que recebe o chamado e, se cadastrada, a equipe dentro dele. */
  setor: Setor;
  equipe: string | null;
  /** Define o prazo do SLA (tabela de prazos por prioridade). */
  prioridade: Prioridade;
  /** Quem vê o serviço como opção nos botões. O reconhecimento vale para todos. */
  publico: Perfil[];
  ativo: boolean;
  ordem: number;
}

export const INTENCOES_SERVICO: Record<IntencaoServico, string> = {
  pop_car: "CAR (procedimento padrão)",
  sistemas: "Sistema",
  hardware: "Equipamento",
  infraestrutura: "Internet e rede",
};

export const DADOS_OBRIGATORIOS: Record<DadoObrigatorio, string> = {
  rp: "RP do equipamento (usuário interno e STI)",
  numero_car: "Número do CAR (passa a ser pedido no fluxo do CAR, Sprint 15)",
};

/** Ações reais que o catálogo pode liberar, e para quais tipos de serviço fazem sentido. */
export const ACOES_CATALOGO: Record<AcaoCatalogo, { rotulo: string; intencoes: IntencaoServico[] }> = {
  abrir_chamado: { rotulo: "Abrir chamado", intencoes: ["sistemas", "hardware", "infraestrutura"] },
  solicitar_sincronizacao_car: { rotulo: "Solicitar sincronização do CAR", intencoes: ["pop_car"] },
  falar_com_analista_car: { rotulo: "Falar com analista (abre chamado na CSTI)", intencoes: ["pop_car"] },
};

export const INTEGRACOES: Record<Integracao, string> = {
  nenhuma: "Sem integração",
  car: "CAR (ainda não conectada)",
  siga: "SIGA (ainda não conectada)",
};

const TODOS: Perfil[] = ["externo", "servidor", "sti"];
const INTERNOS: Perfil[] = ["servidor", "sti"];

const sistema = (s: Pick<Servico, "id" | "nome" | "sinonimos" | "ordem"> & Partial<Servico>): Servico => ({
  grupo: null,
  intencao: "sistemas",
  expressoes: [],
  pergunta: null,
  dadosObrigatorios: [],
  acoes: ["abrir_chamado"],
  integracao: "nenhuma",
  setor: "CSTI",
  equipe: null,
  prioridade: "media",
  publico: TODOS,
  ativo: true,
  ...s,
});

/**
 * Catálogo inicial. É o mesmo que a migração da Sprint 14 grava no banco (um teste confere) e o que vale
 * no modo demonstração. Depois de publicado, quem manda é o que a STI cadastrar na tela.
 */
export const CATALOGO_PADRAO: Servico[] = [
  sistema({
    id: "car",
    nome: "CAR (Cadastro Ambiental Rural)",
    intencao: "pop_car",
    sinonimos: ["car", "cadastro ambiental rural", "sicar", "simcar"],
    expressoes: ["cadastro da fazenda", "cadastro da propriedade", "cadastro do imovel rural", "nao sincroniza"],
    acoes: ["solicitar_sincronizacao_car", "falar_com_analista_car"],
    integracao: "car",
    ordem: 10,
  }),
  sistema({
    id: "siga",
    nome: "SIGA",
    // "siga" sozinho também é verbo ("siga os passos"): só conta com contexto de sistema.
    sinonimos: ["no siga", "o siga", "do siga", "ao siga", "sistema siga", "siga sema"],
    pergunta: "Em qual módulo do SIGA?",
    integracao: "siga",
    ordem: 20,
  }),
  sistema({
    id: "siga-licenciamento",
    nome: "SIGA - Licenciamento",
    grupo: "siga",
    sinonimos: ["siga licenciamento", "licenciamento"],
    expressoes: ["licenca ambiental", "emitir licenca", "renovar licenca", "pedido de licenca"],
    integracao: "siga",
    ordem: 21,
  }),
  sistema({
    id: "siga-hidrico",
    nome: "SIGA - Hídrico",
    grupo: "siga",
    sinonimos: ["siga hidrico", "hidrico", "recursos hidricos"],
    expressoes: ["outorga", "outorga de agua", "uso da agua", "poco artesiano"],
    integracao: "siga",
    ordem: 22,
  }),
  sistema({
    id: "siga-fiscalizacao",
    nome: "SIGA - Fiscalização",
    grupo: "siga",
    sinonimos: ["siga fiscalizacao", "fiscalizacao"],
    expressoes: ["auto de infracao", "termo de embargo", "embargo"],
    integracao: "siga",
    ordem: 23,
  }),
  sistema({
    id: "siga-responsabilizacao",
    nome: "SIGA - Responsabilização",
    grupo: "siga",
    sinonimos: ["siga responsabilizacao", "responsabilizacao"],
    expressoes: ["processo administrativo", "defesa administrativa", "recurso administrativo"],
    integracao: "siga",
    ordem: 24,
  }),
  sistema({
    id: "siga-arrecadacao",
    nome: "SIGA - Arrecadação",
    grupo: "siga",
    sinonimos: ["siga arrecadacao", "arrecadacao"],
    expressoes: ["boleto", "guia de pagamento", "emitir guia", "segunda via da guia"],
    integracao: "siga",
    ordem: 25,
  }),
  sistema({ id: "simlam", nome: "SIMLAM", sinonimos: ["simlam"], ordem: 30 }),
  sistema({
    id: "sisflora",
    nome: "SISFLORA",
    sinonimos: ["sisflora"],
    expressoes: ["credito florestal", "guia florestal", "transporte de madeira", "ceprof"],
    ordem: 40,
  }),
  sistema({ id: "sigpas", nome: "SIGPAS", sinonimos: ["sigpas"], publico: INTERNOS, ordem: 50 }),
  sistema({
    id: "equipamento",
    nome: "Equipamento (computador, impressora...)",
    intencao: "hardware",
    sinonimos: ["computador", "pc", "notebook", "hardware", "impressora", "monitor", "teclado", "mouse"],
    expressoes: ["nao liga", "tela azul", "tela preta", "nao imprime"],
    dadosObrigatorios: ["rp"],
    setor: "GATI",
    publico: INTERNOS,
    ordem: 60,
  }),
  sistema({
    id: "rede",
    nome: "Internet e rede",
    intencao: "infraestrutura",
    sinonimos: ["internet", "rede", "wifi", "wi-fi", "vpn", "cabo de rede"],
    expressoes: ["sem conexao", "conexao caiu", "internet caindo", "sem sinal"],
    setor: "INFRA",
    prioridade: "urgente",
    publico: INTERNOS,
    ordem: 70,
  }),
];

// ---------------------------------------------------------------------------------------------------------
// Reconhecimento: nome, sinônimos e expressões, tolerando erros de digitação.
// ---------------------------------------------------------------------------------------------------------

/** "SIGA-Licenciamento!!" e "siga  licenciamento" viram "siga licenciamento" (sem acento, sem pontuação). */
export function prepararTexto(texto: string): string {
  return normalizar(texto)
    .replace(/[-_/]+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Erros de digitação aceitos numa palavra: nenhum até 4 letras, 1 até 8 letras, 2 a partir de 9. */
export function toleranciaPara(tamanho: number): number {
  return tamanho < 5 ? 0 : tamanho < 9 ? 1 : 2;
}

/**
 * Distância de edição com troca de letras vizinhas (Damerau, versão OSA): "sisflroa" → "sisflora" = 1.
 * Para cedo quando passa de `maximo`.
 */
export function distancia(a: string, b: string, maximo = Infinity): number {
  if (Math.abs(a.length - b.length) > maximo) return maximo + 1;
  const linhas: number[][] = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const linha = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(linhas[i - 1][j] + 1, linha[j - 1] + 1, linhas[i - 1][j - 1] + custo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, linhas[i - 2][j - 2] + 1);
      linha.push(v);
      menor = Math.min(menor, v);
    }
    if (menor > maximo) return maximo + 1;
    linhas.push(linha);
  }
  return linhas[a.length][b.length];
}

/** Palavra digitada × palavra do catálogo. Com erro, só se a primeira letra bater (evita falsos acertos). */
function palavraParecida(digitada: string, termo: string): boolean {
  if (digitada === termo) return true;
  const tol = toleranciaPara(termo.length);
  return tol > 0 && digitada[0] === termo[0] && distancia(digitada, termo, tol) <= tol;
}

export interface Identificacao {
  servico: Servico;
  /** Termo do catálogo que casou. */
  termo: string;
  /** Casou com erro de digitação (ou palavra separada, como "sis flora"). */
  aproximado: boolean;
  /** Trecho da mensagem que casou. */
  trecho: string;
}

/** Ordem de precedência, igual à das regras: CAR, depois um sistema nomeado, depois rede, depois equipamento. */
const PRECEDENCIA: Record<IntencaoServico, number> = { pop_car: 4, sistemas: 3, infraestrutura: 2, hardware: 1 };

/** Termos reconhecidos: sinônimos e expressões. O nome não entra sozinho ("SIGA" também é verbo): vai nos sinônimos. */
export const termosDe = (s: Pick<Servico, "sinonimos" | "expressoes">) =>
  [...s.sinonimos, ...s.expressoes].map(prepararTexto).filter((t) => t.length >= 2);

/** Procura o termo nas palavras da mensagem: exato (palavra inteira) ou aproximado. */
function procurar(palavras: string[], termo: string): { aproximado: boolean; trecho: string } | null {
  const partes = termo.split(" ");
  const n = partes.length;
  for (let i = 0; i + n <= palavras.length; i++) {
    const janela = palavras.slice(i, i + n);
    if (janela.every((p, k) => p === partes[k])) return { aproximado: false, trecho: janela.join(" ") };
  }
  for (let i = 0; i + n <= palavras.length; i++) {
    const janela = palavras.slice(i, i + n);
    if (janela.every((p, k) => palavraParecida(p, partes[k]))) return { aproximado: true, trecho: janela.join(" ") };
  }
  // Palavra única separada sem querer: "sis flora" → "sisflora".
  if (n === 1 && termo.length >= 6) {
    for (let i = 0; i + 2 <= palavras.length; i++) {
      const junto = palavras[i] + palavras[i + 1];
      if (palavraParecida(junto, termo)) return { aproximado: true, trecho: `${palavras[i]} ${palavras[i + 1]}` };
    }
  }
  return null;
}

/**
 * Qual serviço do catálogo a mensagem cita. Critérios, nesta ordem: precedência do tipo de serviço,
 * acerto exato antes de aproximado, termo mais longo (mais específico) e a ordem do catálogo.
 * Se venceu um sistema principal e um módulo dele também foi citado (mesmo com erro), vale o módulo:
 * "erro no siga licensiamento" é o SIGA - Licenciamento. Serviços desativados não são reconhecidos.
 */
export function identificarServico(texto: string, catalogo: Servico[]): Identificacao | null {
  const palavras = prepararTexto(texto).split(" ").filter(Boolean);
  if (!palavras.length) return null;
  const achados: (Identificacao & { pontos: number[] })[] = [];
  for (const servico of catalogo) {
    if (!servico.ativo) continue;
    let melhorDoServico: (Identificacao & { pontos: number[] }) | null = null;
    for (const termo of termosDe(servico)) {
      const achado = procurar(palavras, termo);
      if (!achado) continue;
      const pontos = [PRECEDENCIA[servico.intencao], achado.aproximado ? 0 : 1, termo.length, -servico.ordem];
      if (!melhorDoServico || maior(pontos, melhorDoServico.pontos)) melhorDoServico = { servico, termo, ...achado, pontos };
    }
    if (melhorDoServico) achados.push(melhorDoServico);
  }
  const ordenar = (lista: typeof achados) => lista.sort((a, b) => (maior(a.pontos, b.pontos) ? -1 : maior(b.pontos, a.pontos) ? 1 : 0));
  let vencedor = ordenar(achados)[0];
  if (!vencedor) return null;
  const modulo = ordenar(achados.filter((a) => a.servico.grupo === vencedor.servico.id))[0];
  if (modulo) vencedor = modulo;
  return { servico: vencedor.servico, termo: vencedor.termo, aproximado: vencedor.aproximado, trecho: vencedor.trecho };
}

function maior(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/**
 * O melhor termo de uma lista que aparece no texto (exato antes de aproximado, depois o mais longo).
 * Mesma tolerância a erros de digitação do catálogo. Usado também pela base de conhecimento (gatilhos).
 */
export function encontrarTermo(texto: string, termos: string[]): { termo: string; aproximado: boolean; trecho: string; pontos: number[] } | null {
  const palavras = prepararTexto(texto).split(" ").filter(Boolean);
  if (!palavras.length) return null;
  let melhor: { termo: string; aproximado: boolean; trecho: string; pontos: number[] } | null = null;
  for (const termo of termos.map(prepararTexto).filter((t) => t.length >= 2)) {
    const achado = procurar(palavras, termo);
    if (!achado) continue;
    const pontos = [achado.aproximado ? 0 : 1, termo.length];
    if (!melhor || maior(pontos, melhor.pontos)) melhor = { termo, ...achado, pontos };
  }
  return melhor;
}

// ---------------------------------------------------------------------------------------------------------
// Perguntas de esclarecimento: qual sistema, qual módulo.
// ---------------------------------------------------------------------------------------------------------

/** Opção especial quando o sistema não está na lista. */
export const OUTRO_SISTEMA = { id: "outro", rotulo: "Outro sistema" } as const;

const visivelPara = (s: Servico, perfil: Perfil | null) => s.ativo && (perfil === null || s.publico.includes(perfil));
const porOrdem = (a: Servico, b: Servico) => a.ordem - b.ordem;

/** Módulos ativos de um sistema principal que o perfil vê. */
export function modulosDe(catalogo: Servico[], grupoId: string, perfil: Perfil | null): Servico[] {
  return catalogo.filter((s) => s.grupo === grupoId && visivelPara(s, perfil)).sort(porOrdem);
}

/** Sistemas (e o CAR) que aparecem como opção em "Em qual sistema?". */
export function sistemasPara(catalogo: Servico[], perfil: Perfil | null): Servico[] {
  return catalogo
    .filter((s) => s.grupo === null && (s.intencao === "sistemas" || s.intencao === "pop_car") && visivelPara(s, perfil))
    .sort(porOrdem);
}

export interface Esclarecimento {
  /** "sistema" (falta saber o sistema) ou o id do sistema principal (falta o módulo). */
  alvo: string;
  pergunta: string;
  opcoes: { id: string; rotulo: string }[];
}

export const PERGUNTA_SISTEMA = "Em qual sistema está acontecendo? Toque em uma opção ou escreva o nome.";

/**
 * Pergunta do catálogo para o que falta: sem serviço identificado, qual sistema; num sistema principal
 * com módulos, qual módulo (com a saída "Não sei o módulo"). Null quando não há nada a perguntar.
 */
export function montarEsclarecimento(catalogo: Servico[], servico: Servico | null, perfil: Perfil | null): Esclarecimento | null {
  if (!servico) {
    const opcoes = sistemasPara(catalogo, perfil).map((s) => ({ id: s.id, rotulo: s.nome }));
    return { alvo: "sistema", pergunta: PERGUNTA_SISTEMA, opcoes: [...opcoes, { ...OUTRO_SISTEMA }] };
  }
  const modulos = modulosDe(catalogo, servico.id, perfil);
  if (!modulos.length) return null;
  return {
    alvo: servico.id,
    pergunta: servico.pergunta?.trim() || `Em qual módulo do ${servico.nome}?`,
    opcoes: [...modulos.map((s) => ({ id: s.id, rotulo: s.nome })), { id: servico.id, rotulo: "Não sei o módulo" }],
  };
}

/** O que a orquestração precisa saber do serviço para decidir (ver decidirAcao). */
export interface ResumoServico {
  id: string;
  nome: string;
  /** Módulos que o usuário ainda pode escolher. Maior que zero: pergunta o módulo. */
  modulos: number;
}

export function resumoServico(catalogo: Servico[], servico: Servico | null, perfil: Perfil | null): ResumoServico | null {
  return servico ? { id: servico.id, nome: servico.nome, modulos: modulosDe(catalogo, servico.id, perfil).length } : null;
}

/**
 * Junta o que a IA indicou com o que o catálogo reconheceu sozinho. O catálogo é a rede de segurança:
 * se ele achou um serviço de precedência maior (ex.: o SIGA em "meu computador não abre o SIGA"), vale ele;
 * se achou o módulo do sistema que a IA indicou, vale o módulo (mais específico); senão, vale a IA.
 */
export function combinarServico(idDaIa: string | null | undefined, local: Identificacao | null, catalogo: Servico[]): Servico | null {
  const ia = idDaIa ? (catalogo.find((s) => s.id === idDaIa && s.ativo) ?? null) : null;
  const doCatalogo = local?.servico ?? null;
  if (!ia) return doCatalogo;
  if (!doCatalogo) return ia;
  if (doCatalogo.grupo === ia.id) return doCatalogo;
  return PRECEDENCIA[doCatalogo.intencao] > PRECEDENCIA[ia.intencao] ? doCatalogo : ia;
}

/**
 * Assunto do chamado de sistema com o nome do sistema: "SIGA - Licenciamento: Erro ao emitir licença".
 * Não repete o nome se o assunto já o cita; equipamento e rede ficam como estão.
 */
export function assuntoComServico(assunto: string, servico: Pick<Servico, "nome" | "intencao"> | null): string {
  if (!servico || servico.intencao !== "sistemas") return assunto.slice(0, 200);
  const nome = prepararTexto(servico.nome.replace(/\(.*\)/, ""));
  const jaCita = ` ${prepararTexto(assunto)} `.includes(` ${nome} `);
  return (jaCita ? assunto : `${servico.nome}: ${assunto}`).slice(0, 200);
}

/** Linha que vai na descrição do chamado para a STI saber o serviço e o responsável cadastrados. */
export function linhaDoServico(servico: Pick<Servico, "nome" | "setor" | "equipe">): string {
  return `Serviço (catálogo): ${servico.nome}. Responsável: ${servico.setor}${servico.equipe ? ` · ${servico.equipe}` : ""}.`;
}

// ---------------------------------------------------------------------------------------------------------
// Edição pela STI
// ---------------------------------------------------------------------------------------------------------

/** Código do serviço a partir do nome: "SIGA - Licenciamento" → "siga-licenciamento" (único no catálogo). */
export function gerarId(nome: string, existentes: string[]): string {
  const base = prepararTexto(nome).replace(/\s+/g, "-").slice(0, 36).replace(/-+$/g, "") || "servico";
  let id = base.length >= 2 ? base : `servico-${base}`;
  for (let n = 2; existentes.includes(id); n++) id = `${base}-${n}`;
  return id;
}

/** Limpa listas de termos: sem espaços sobrando, sem vazios e sem repetidos (comparando sem acento). */
export function limparTermos(termos: string[]): string[] {
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const t of termos.map((x) => x.trim().replace(/\s+/g, " "))) {
    const chave = prepararTexto(t);
    if (chave.length < 2 || vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push(t);
  }
  return saida;
}

/**
 * Regras que a tela e a API conferem antes de gravar. Devolve as mensagens de erro (vazio = pode gravar).
 * `catalogo` é o catálogo atual, sem a versão nova deste serviço.
 */
export function validarServico(s: Servico, catalogo: Servico[]): string[] {
  const erros: string[] = [];
  const outros = catalogo.filter((x) => x.id !== s.id);
  if (s.grupo !== null) {
    const grupo = outros.find((x) => x.id === s.grupo);
    if (!grupo) erros.push("O sistema principal escolhido não existe.");
    else if (grupo.grupo !== null) erros.push("O sistema principal não pode ser um módulo de outro sistema.");
    if (outros.some((x) => x.grupo === s.id)) erros.push("Este serviço tem módulos, então não pode ser módulo de outro.");
    if (s.intencao !== "sistemas") erros.push("Só sistemas podem ter módulos.");
  }
  if (!termosDe(s).length) erros.push("Informe ao menos um sinônimo ou expressão: é por eles que o agente reconhece o serviço.");
  const invalidas = s.acoes.filter((a) => !ACOES_CATALOGO[a].intencoes.includes(s.intencao));
  if (invalidas.length) erros.push(`Ação que não serve para este tipo de serviço: ${invalidas.map((a) => ACOES_CATALOGO[a].rotulo).join(", ")}.`);
  if (s.intencao === "pop_car" && !s.acoes.length) erros.push("Escolha ao menos uma ação para o CAR.");
  if (s.intencao !== "pop_car" && !s.acoes.includes("abrir_chamado")) erros.push("Sem abrir chamado, o usuário fica sem saída: mantenha essa ação.");
  if (s.dadosObrigatorios.includes("rp") && s.intencao !== "hardware") erros.push("O RP só vale para equipamento.");
  if (!s.publico.length) erros.push("Escolha ao menos um perfil que vê o serviço.");
  return erros;
}
