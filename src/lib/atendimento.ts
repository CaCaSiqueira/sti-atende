import "server-only";
import { assuntoComServico, linhaDoServico, montarEsclarecimento, OUTRO_SISTEMA, resumoServico, type ResumoServico, type Servico } from "./catalogo";
import { carregarCatalogo } from "./catalogo-repo";
import { criarChamado, listarChamados } from "./chamados";
import {
  ACAO_CONSULTAR,
  acaoOferecida,
  etapaParaDecisao,
  pedeConsultaDeChamados,
  respostaDeEscolha,
  rpNaMensagem,
  TEXTO_REPETIR_ESCOLHA,
  type IdAcao,
  type RespostaAgente,
} from "./conversa";
import { auditar, carregarConversa, criarConversa, destravarEtapa, salvarConversa, travarEtapa, type Conversa } from "./conversas";
import { analisarMensagem, type Analise } from "./ia";
import { decidirAcao } from "./orquestracao";
import type { Usuario } from "./perfil";
import { chamadoInterno, ehSti, rpValido } from "./permissoes";
import { SETORES, STATUS, STATUS_USUARIO, statusParaUsuario } from "./setores";
import { solicitarSincronizacaoCar } from "./sync-car";

/**
 * Orquestrador do atendimento (ConversationOrchestrator): mensagem → interpretação (IA ou regras, com o
 * catálogo de serviços) → decisão (lib/orquestracao.ts) → próxima etapa da conversa, guardada no servidor.
 * As ações só são executadas se foram oferecidas nesta conversa, a quem é dono dela, com trava contra clique duplo.
 */

export type ResultadoAtendimento = { ok: true; resposta: RespostaAgente } | { ok: false; status: number; erro: string; campo?: "rp" };

export interface ValoresAcao {
  rp?: string;
  servico?: string;
}

const falha = (status: number, erro: string, campo?: "rp"): ResultadoAtendimento => ({ ok: false, status, erro, campo });

function montar(conversa: Conversa, r: Partial<RespostaAgente> & Pick<RespostaAgente, "texto" | "fonte">): RespostaAgente {
  return {
    conversaId: conversa.id,
    aviso: null,
    intencao: conversa.contexto.intencao ?? null,
    servico: conversa.contexto.servico ?? null,
    estado: conversa.contexto.estado,
    pendentes: [],
    acoes: conversa.contexto.acoes,
    protocolo: null,
    ...r,
  };
}

const autor = (u: Usuario | null) => ({ solicitante: u?.nome, solicitanteId: u?.id });

/** Relato do usuário e, quando identificado, o serviço e o responsável cadastrados no catálogo. */
const descricaoCom = (relato: string, servico: Servico | null | undefined) => (servico ? `${relato}\n\n${linhaDoServico(servico)}` : relato);

async function consultarChamados(usuario: Usuario | null, conversa: Conversa): Promise<RespostaAgente> {
  const lista = (await listarChamados(usuario)).slice(0, 5);
  const sti = ehSti(usuario);
  await auditar(conversa.id, usuario?.id ?? null, "acao_executada", { acao: "consultar_chamados", total: lista.length });
  return montar(conversa, {
    texto: lista.length ? "Estes são os chamados mais recentes:" : "Você ainda não tem chamados abertos.",
    fonte: "sistema",
    acoes: conversa.contexto.acoes.filter((a) => a.id !== "consultar_chamados"),
    chamados: lista.map((c) => ({
      id: c.id,
      assunto: c.assunto,
      status: sti ? STATUS[c.status].rotulo : STATUS_USUARIO[statusParaUsuario(c.status)].rotulo,
    })),
  });
}

/**
 * Da interpretação à próxima etapa: decide (orquestração), pergunta o que falta (catálogo) ou abre o chamado.
 * Grava a conversa no fim, o que também libera a trava de uma ação em andamento.
 */
async function avancar(
  usuario: Usuario | null,
  conversa: Conversa,
  analise: Analise,
  relato: string,
  catalogo: Servico[],
  resumo: ResumoServico | null,
): Promise<RespostaAgente> {
  const usuarioId = usuario?.id ?? null;
  const perfil = usuario?.perfil ?? null;
  const acao = decidirAcao({ ...analise, servico: resumo }, perfil);
  await auditar(conversa.id, usuarioId, "decisao", {
    acao: acao.tipo,
    setor: acao.setor,
    prioridade: acao.prioridade,
    perfil,
    servico: analise.servico?.id ?? (resumo?.id === OUTRO_SISTEMA.id ? OUTRO_SISTEMA.id : null),
  });

  const esclarecimento = acao.tipo === "esclarecer_servico" ? montarEsclarecimento(catalogo, analise.servico, perfil) : null;
  const etapa = etapaParaDecisao(acao, analise, relato, esclarecimento);
  let protocolo: string | null = null;
  if (acao.tipo === "abrir_chamado") {
    const chamado = await criarChamado({
      assunto: assuntoComServico(analise.assunto, analise.servico),
      descricao: descricaoCom(relato, analise.servico),
      setor: analise.setor,
      prioridade: analise.prioridade,
      origem: "chat",
      classificadoPor: analise.fonte,
      interno: chamadoInterno(perfil),
      ...autor(usuario),
    });
    protocolo = chamado.id;
    etapa.contexto.protocolo = protocolo;
    await auditar(conversa.id, usuarioId, "acao_executada", { acao: "abrir_chamado", protocolo, setor: chamado.setor, servico: analise.servico?.id ?? null });
  }
  conversa.contexto = etapa.contexto;
  await salvarConversa(conversa);
  return montar(conversa, { texto: etapa.texto, aviso: etapa.aviso, fonte: analise.fonte, pendentes: etapa.pendentes, protocolo });
}

export async function processarMensagem(usuario: Usuario | null, conversaId: string | undefined, mensagem: string): Promise<ResultadoAtendimento> {
  const usuarioId = usuario?.id ?? null;
  const perfil = usuario?.perfil ?? null;
  const conversa = (await carregarConversa(conversaId, usuarioId)) ?? (await criarConversa(usuarioId, perfil));
  const catalogo = await carregarCatalogo();

  // Resposta à pergunta pendente: o RP escrito na mensagem vale como o campo preenchido.
  const rp = rpNaMensagem(conversa.contexto, mensagem);
  if (rp) return executarAcao(usuario, conversa.id, "informar_rp", { rp });

  // Resposta escrita a "em qual sistema/módulo?": vale como o botão.
  const escolha = respostaDeEscolha(conversa.contexto, mensagem, catalogo);
  if (escolha === "repetir") return { ok: true, resposta: montar(conversa, { texto: TEXTO_REPETIR_ESCOLHA, fonte: "sistema" }) };
  if (escolha) return executarAcao(usuario, conversa.id, "escolher_servico", { servico: escolha.servico });

  if (pedeConsultaDeChamados(mensagem)) return { ok: true, resposta: await consultarChamados(usuario, conversa) };

  // Assunto novo (ou mudança de assunto): interpreta de novo.
  const analise = await analisarMensagem(mensagem, catalogo);
  await auditar(conversa.id, usuarioId, "classificacao", {
    intencao: analise.intencao,
    fonte: analise.fonte,
    setor: analise.setor,
    prioridade: analise.prioridade,
    termo: analise.termo,
    servico: analise.servico?.id ?? null,
    aproximado: analise.aproximado,
  });
  const resumo = resumoServico(catalogo, analise.servico, perfil);
  return { ok: true, resposta: await avancar(usuario, conversa, analise, mensagem, catalogo, resumo) };
}

/** Texto depois de escolher o sistema: o chamado é aberto com o sistema certo. */
function textoDaEscolha(escolhido: Servico | null): string | null {
  if (!escolhido) return `Certo. Abri o chamado para a ${SETORES.CSTI.sigla}, que vai identificar o sistema e cuidar do seu caso.`;
  return escolhido.intencao === "sistemas" ? `Certo: ${escolhido.nome}. Abri o chamado para a ${SETORES[escolhido.setor].sigla}, que vai cuidar do seu caso.` : null;
}

export async function executarAcao(
  usuario: Usuario | null,
  conversaId: string,
  id: Exclude<IdAcao, "responder">,
  valores: ValoresAcao = {},
): Promise<ResultadoAtendimento> {
  const usuarioId = usuario?.id ?? null;
  const conversa = await carregarConversa(conversaId, usuarioId);
  if (!conversa) return falha(404, "Conversa não encontrada. Comece uma nova mensagem.");

  const recusar = async (status: number, motivo: string, erro: string, campo?: "rp") => {
    await auditar(conversa.id, usuarioId, "acao_recusada", { acao: id, motivo, ...(id === "escolher_servico" ? { servico: valores.servico ?? null } : {}) });
    return falha(status, erro, campo);
  };

  if (id === "consultar_chamados") {
    if (!acaoOferecida(conversa.contexto, id)) return recusar(409, "nao_oferecida", "Essa ação não está disponível nesta etapa da conversa.");
    return { ok: true, resposta: await consultarChamados(usuario, conversa) };
  }

  // Clique repetido depois de concluído: devolve o mesmo chamado, sem abrir outro.
  if (id !== "solicitar_sincronizacao_car" && conversa.contexto.estado === "concluido" && conversa.contexto.protocolo) {
    return { ok: true, resposta: montar(conversa, { texto: "Esse chamado já foi aberto.", fonte: "sistema", protocolo: conversa.contexto.protocolo }) };
  }
  if (!acaoOferecida(conversa.contexto, id, valores.servico)) {
    return recusar(409, "nao_oferecida", "Essa ação não está disponível nesta etapa da conversa.");
  }

  const estadoAntes = conversa.contexto.estado;
  if (id === "informar_rp") {
    const rp = valores.rp?.trim() ?? "";
    if (!rpValido(rp)) {
      return recusar(400, "rp_invalido", rp ? "Use só números, como na etiqueta de patrimônio." : "Informe o RP para abrir o chamado.", "rp");
    }
  }
  const catalogo = await carregarCatalogo();
  const escolhido = id === "escolher_servico" && valores.servico !== OUTRO_SISTEMA.id ? (catalogo.find((s) => s.id === valores.servico && s.ativo) ?? null) : null;
  if (id === "escolher_servico" && valores.servico !== OUTRO_SISTEMA.id && !escolhido) {
    return recusar(409, "servico_indisponivel", "Essa opção não está mais disponível. Escreva o problema de novo, por favor.");
  }
  if (!(await travarEtapa(conversa.id, estadoAntes))) {
    return recusar(409, "em_andamento", "Já estou cuidando desse pedido. Aguarde um instante.");
  }

  try {
    const ctx = conversa.contexto;
    const servicoDoContexto = ctx.servico ? (catalogo.find((s) => s.id === ctx.servico?.id) ?? null) : null;

    if (id === "escolher_servico") {
      const perfil = usuario?.perfil ?? null;
      // "Não sei o módulo" escolhe o próprio sistema principal: segue com ele, sem perguntar de novo.
      const naoSabeModulo = escolhido !== null && ctx.esclarecendo === escolhido.id;
      const resumo: ResumoServico | null = !escolhido
        ? { id: OUTRO_SISTEMA.id, nome: OUTRO_SISTEMA.rotulo, modulos: 0 }
        : naoSabeModulo
          ? { id: escolhido.id, nome: escolhido.nome, modulos: 0 }
          : resumoServico(catalogo, escolhido, perfil);
      await auditar(conversa.id, usuarioId, "acao_executada", { acao: id, servico: valores.servico });
      const analise: Analise = {
        intencao: escolhido?.intencao ?? "sistemas",
        setor: escolhido?.setor ?? "CSTI",
        prioridade: escolhido?.prioridade ?? "media",
        termo: null,
        assunto: ctx.assunto ?? "Problema em sistema",
        resposta: textoDaEscolha(escolhido),
        fonte: ctx.fonte ?? "regras",
        servico: escolhido,
        aproximado: false,
      };
      return { ok: true, resposta: await avancar(usuario, conversa, analise, ctx.relato ?? "", catalogo, resumo) };
    }

    if (id === "informar_rp") {
      const rp = valores.rp!.trim();
      const chamado = await criarChamado({
        assunto: ctx.assunto ?? "Equipamento com defeito",
        descricao: descricaoCom(`Pedido feito pelo Assistente IA. Relato do usuário: ${ctx.relato ?? ""}`, servicoDoContexto),
        setor: ctx.setor ?? "GATI",
        prioridade: ctx.prioridade ?? "media",
        origem: "chat",
        classificadoPor: ctx.fonte ?? "regras",
        interno: chamadoInterno(usuario?.perfil),
        rpEquipamento: rp,
        ...autor(usuario),
      });
      conversa.contexto = { ...ctx, estado: "concluido", protocolo: chamado.id, acoes: [ACAO_CONSULTAR] };
      await salvarConversa(conversa);
      await auditar(conversa.id, usuarioId, "acao_executada", { acao: id, protocolo: chamado.id, setor: chamado.setor });
      return {
        ok: true,
        resposta: montar(conversa, { texto: `Chamado aberto para a ${SETORES[chamado.setor].sigla} com o RP ${rp}.`, fonte: "sistema", protocolo: chamado.id }),
      };
    }

    if (id === "falar_com_analista_car") {
      const chamado = await criarChamado({
        assunto: "Erro no CAR: atendimento com analista",
        descricao: descricaoCom(`Pedido feito pelo Assistente IA. Relato do usuário: ${ctx.relato ?? "Erro no CAR"}`, servicoDoContexto),
        setor: "CSTI",
        prioridade: ctx.prioridade ?? "media",
        origem: "chat",
        classificadoPor: ctx.fonte ?? "regras",
        interno: chamadoInterno(usuario?.perfil),
        ...autor(usuario),
      });
      conversa.contexto = { ...ctx, estado: "concluido", protocolo: chamado.id, acoes: [ACAO_CONSULTAR] };
      await salvarConversa(conversa);
      await auditar(conversa.id, usuarioId, "acao_executada", { acao: id, protocolo: chamado.id, setor: "CSTI" });
      return { ok: true, resposta: montar(conversa, { texto: "Pronto. Encaminhei seu caso para um analista da CSTI.", fonte: "sistema", protocolo: chamado.id }) };
    }

    // solicitar_sincronizacao_car: a regra de 24h é decidida no banco (lib/sync-car.ts).
    const r = await solicitarSincronizacaoCar(usuarioId ?? `conversa:${conversa.id}`);
    conversa.contexto = { ...ctx, estado: "pop_car", acoes: ctx.acoes.filter((a) => a.id === "falar_com_analista_car") };
    await salvarConversa(conversa);
    await auditar(conversa.id, usuarioId, "acao_executada", {
      acao: id,
      aceita: r.aceita,
      ...(r.aceita ? { status: r.status, simulacao: r.simulacao } : {}),
      liberaEm: new Date(r.liberaEm).toISOString(),
    });
    return {
      ok: true,
      resposta: montar(conversa, {
        texto: r.aceita ? "Pedido de sincronização registrado." : "Já existe um pedido de sincronização nas últimas 24 horas.",
        fonte: "sistema",
        resultadoSync: r.aceita ? { aceita: true, status: r.status, simulacao: r.simulacao, protocolo: r.protocolo, liberaEm: r.liberaEm } : { aceita: false, liberaEm: r.liberaEm },
      }),
    };
  } catch (e) {
    await destravarEtapa(conversa.id, estadoAntes);
    await auditar(conversa.id, usuarioId, "falha", { acao: id, erro: e instanceof Error ? e.message.slice(0, 200) : "erro" });
    throw e;
  }
}
