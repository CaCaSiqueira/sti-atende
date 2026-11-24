// Regras de negócio do laboratório, puras: não leem arquivos, não usam rede e não sabem a hora sozinhas
// (recebem "agora"). São usadas pela API ao propor, ao decidir e de novo no momento da escrita.
import { createHash } from "node:crypto";

export const JANELA_HORAS = 24;
export const VALIDADE_APROVACAO_MINUTOS = 15;
/** Formato FICTÍCIO do laboratório. O formato oficial do número do CAR não foi definido (decisão pendente). */
export const FORMATO_NUMERO_CAR = /^MT-LAB-\d{6}$/;
export const OPERACAO = "sincronizar_car";

const HORA = 3_600_000;
const MINUTO = 60_000;

const MENSAGENS = {
  NUMERO_INVALIDO: "Número do CAR inválido. No laboratório o formato (fictício) é MT-LAB-000000.",
  CADASTRO_INEXISTENTE: "O cadastro informado não existe na base fictícia do laboratório.",
  SEM_ALTERACOES: "Não há alterações pendentes: o cadastro já está em dia e não há o que sincronizar.",
  INTERVALO_24H: "A última sincronização foi há menos de 24 horas. A próxima só pode ser feita a partir de {libera_em}.",
  PROPOSTA_INEXISTENTE: "A proposta informada não existe.",
  PROPOSTA_ALTERADA: "O conteúdo guardado da proposta não confere com a impressão digital registrada: a proposta foi alterada depois de criada.",
  ACAO_DIFERENTE_DA_PROPOSTA: "A ação pedida não é a mesma da proposta (número do CAR ou impressão digital diferentes).",
  SEM_DECISAO_HUMANA: "A proposta ainda não foi aprovada por um responsável autorizado. Nenhuma escrita é feita sem essa aprovação.",
  PROPOSTA_REJEITADA: "A proposta foi rejeitada por um responsável. Nada pode ser executado com ela.",
  PROPOSTA_JA_EXECUTADA: "Esta proposta já foi executada.",
  APROVACAO_EXPIRADA: "A aprovação venceu (vale {validade} minutos). É preciso uma nova aprovação.",
  APROVACAO_JA_UTILIZADA: "Esta aprovação já foi usada. Cada aprovação vale para uma única execução.",
  APROVACAO_DE_OUTRA_ACAO: "A aprovação registrada foi dada para outro conteúdo de ação.",
  CADASTRO_MUDOU: "O cadastro mudou depois da proposta (versão ou alterações pendentes diferentes). É preciso nova proposta e nova aprovação.",
  DECISAO_INVALIDA: "A decisão deve ser \"aprovada\" ou \"rejeitada\".",
  MOTIVO_OBRIGATORIO: "Para rejeitar, informe o motivo.",
  DECISAO_JA_REGISTRADA: "Esta proposta já tem uma decisão registrada.",
  APROVADOR_NAO_AUTORIZADO: "Esta pessoa não está autorizada a aprovar sincronizações.",
  APROVADOR_E_AUTOR: "Quem criou a proposta não pode aprová-la.",
};

/** Motivo padronizado: { codigo, mensagem }. */
export function motivo(codigo, dados = {}) {
  let mensagem = MENSAGENS[codigo] ?? codigo;
  for (const [k, v] of Object.entries(dados)) mensagem = mensagem.replace(`{${k}}`, String(v));
  return { codigo, mensagem };
}

const semRepetir = (motivos) => motivos.filter((m, i) => motivos.findIndex((n) => n.codigo === m.codigo) === i);

/** JSON canônico (chaves em ordem): o mesmo conteúdo sempre gera o mesmo texto e a mesma impressão digital. */
export function canonico(valor) {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(",")}]`;
  if (valor && typeof valor === "object") {
    return `{${Object.keys(valor).sort().map((k) => `${JSON.stringify(k)}:${canonico(valor[k])}`).join(",")}}`;
  }
  return JSON.stringify(valor);
}

export const impressaoDigital = (acao) => `sha256:${createHash("sha256").update(canonico(acao)).digest("hex")}`;

/** A ação exata que uma proposta descreve, tirada do estado atual do cadastro. */
export function acaoDe(cadastro) {
  return {
    operacao: OPERACAO,
    numero: cadastro.numero,
    versao_cadastro: cadastro.versao,
    alteracoes: cadastro.alteracoes_pendentes.map((a) => a.id).sort(),
  };
}

export function numeroValido(numero) {
  return typeof numero === "string" && FORMATO_NUMERO_CAR.test(numero);
}

/** Data e hora no fuso de Cuiabá (UTC-4), para mostrar às pessoas. */
export const emCuiaba = (data) =>
  data ? `${new Date(data).toLocaleString("pt-BR", { timeZone: "America/Cuiaba", dateStyle: "short", timeStyle: "short" })} (horário de Cuiabá)` : null;

/** Situação da última sincronização em relação à janela de 24 horas. */
export function situacaoDaJanela(ultimaSincronizacaoEm, agora) {
  if (!ultimaSincronizacaoEm) {
    return { ultima_sincronizacao_em: null, ultima_sincronizacao_cuiaba: null, horas_desde: null, janela_horas: JANELA_HORAS, libera_em: null, libera_em_cuiaba: null, dentro_da_janela: false };
  }
  const ultima = new Date(ultimaSincronizacaoEm);
  const libera = new Date(ultima.getTime() + JANELA_HORAS * HORA);
  return {
    ultima_sincronizacao_em: ultima.toISOString(),
    ultima_sincronizacao_cuiaba: emCuiaba(ultima),
    horas_desde: Math.round(((agora - ultima) / HORA) * 10) / 10,
    janela_horas: JANELA_HORAS,
    libera_em: libera.toISOString(),
    libera_em_cuiaba: emCuiaba(libera),
    dentro_da_janela: libera > agora,
  };
}

/** Pode sincronizar agora? (cadastro existe, há alterações e passaram 24 horas). */
export function avaliarSincronizacao(cadastro, agora) {
  if (!cadastro) return { permitida: false, motivos: [motivo("CADASTRO_INEXISTENTE")] };
  const motivos = [];
  if (!cadastro.alteracoes_pendentes.length) motivos.push(motivo("SEM_ALTERACOES"));
  const janela = situacaoDaJanela(cadastro.ultima_sincronizacao_em, agora);
  if (janela.dentro_da_janela) motivos.push(motivo("INTERVALO_24H", { libera_em: janela.libera_em_cuiaba }));
  return { permitida: motivos.length === 0, motivos, janela };
}

/** Uma pessoa pode registrar esta decisão sobre esta proposta? Devolve a lista de impedimentos (vazia = pode). */
export function validarDecisao({ proposta, aprovador, decisao, motivoTexto }) {
  if (!proposta) return [motivo("PROPOSTA_INEXISTENTE")];
  const motivos = [];
  if (!aprovador?.pode_aprovar) motivos.push(motivo("APROVADOR_NAO_AUTORIZADO"));
  if (aprovador && aprovador.id === proposta.criada_por) motivos.push(motivo("APROVADOR_E_AUTOR"));
  if (decisao !== "aprovada" && decisao !== "rejeitada") motivos.push(motivo("DECISAO_INVALIDA"));
  if (decisao === "rejeitada" && !String(motivoTexto ?? "").trim()) motivos.push(motivo("MOTIVO_OBRIGATORIO"));
  if (proposta.status !== "aguardando_aprovacao") motivos.push(motivo("DECISAO_JA_REGISTRADA"));
  if (impressaoDigital(proposta.acao) !== proposta.hash_acao) motivos.push(motivo("PROPOSTA_ALTERADA"));
  return motivos;
}

export const expiraEm = (decididaEm) => new Date(new Date(decididaEm).getTime() + VALIDADE_APROVACAO_MINUTOS * MINUTO);

/**
 * Conferência completa NO MOMENTO DA ESCRITA. Tudo é verificado de novo com o estado atual: a proposta, a aprovação
 * humana (existe, é desta ação, está no prazo, não foi usada) e as regras de negócio do cadastro (24 horas incluídas).
 * Devolve a lista de impedimentos; a escrita só acontece se ela vier vazia.
 */
export function validarExecucao({ proposta, pedido, aprovacao, cadastro, agora }) {
  if (!proposta) return [motivo("PROPOSTA_INEXISTENTE")];
  const motivos = [];
  if (impressaoDigital(proposta.acao) !== proposta.hash_acao) motivos.push(motivo("PROPOSTA_ALTERADA"));
  if (pedido.numero !== proposta.acao.numero || pedido.hash_acao !== proposta.hash_acao) motivos.push(motivo("ACAO_DIFERENTE_DA_PROPOSTA"));
  if (proposta.executada) motivos.push(motivo("PROPOSTA_JA_EXECUTADA"));

  if (!aprovacao) motivos.push(motivo("SEM_DECISAO_HUMANA"));
  else if (aprovacao.decisao === "rejeitada") motivos.push(motivo("PROPOSTA_REJEITADA"));
  else {
    if (aprovacao.utilizada) motivos.push(motivo("APROVACAO_JA_UTILIZADA"));
    if (new Date(aprovacao.expira_em) <= agora) motivos.push(motivo("APROVACAO_EXPIRADA", { validade: VALIDADE_APROVACAO_MINUTOS }));
    if (aprovacao.hash_acao !== proposta.hash_acao) motivos.push(motivo("APROVACAO_DE_OUTRA_ACAO"));
  }

  const atual = avaliarSincronizacao(cadastro, agora);
  motivos.push(...atual.motivos);
  if (cadastro && impressaoDigital(acaoDe(cadastro)) !== proposta.hash_acao) motivos.push(motivo("CADASTRO_MUDOU"));
  return semRepetir(motivos);
}

/** Aplica a sincronização fictícia a uma cópia do cadastro. Não grava nada: quem grava é o armazenamento. */
export function aplicarSincronizacao(cadastro, { sincronizacaoId, agora }) {
  const quando = agora.toISOString();
  return {
    ...cadastro,
    versao: cadastro.versao + 1,
    alteracoes_pendentes: [],
    alteracoes_aplicadas: [
      ...(cadastro.alteracoes_aplicadas ?? []),
      ...cadastro.alteracoes_pendentes.map((a) => ({ ...a, aplicada_em: quando, sincronizacao_id: sincronizacaoId })),
    ],
    ultima_sincronizacao_em: quando,
    situacao_sincronizacao: "sincronizado",
  };
}

/** Diferenças campo a campo entre o antes e o depois (para a auditoria e as evidências). */
export function diferencas(antes, depois) {
  const campos = [...new Set([...Object.keys(antes ?? {}), ...Object.keys(depois ?? {})])].sort();
  return campos
    .filter((c) => canonico(antes?.[c]) !== canonico(depois?.[c]))
    .map((campo) => ({ campo, antes: antes?.[campo] ?? null, depois: depois?.[campo] ?? null }));
}

/** Texto curto para o agente e para quem aprova: riscos da ação proposta. */
export function riscosDaSincronizacao(cadastro) {
  return [
    `Envia ${cadastro.alteracoes_pendentes.length} alteração(ões) pendente(s) do cadastro (fictício) e muda a versão de ${cadastro.versao} para ${cadastro.versao + 1}.`,
    "Depois de executada, uma nova sincronização deste cadastro só será permitida após 24 horas.",
    "Se as alterações pendentes estiverem erradas, elas serão enviadas assim mesmo: confira a lista antes de aprovar.",
  ];
}
