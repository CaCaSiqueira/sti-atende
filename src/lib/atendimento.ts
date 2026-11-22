import "server-only";
import { criarChamado, listarChamados } from "./chamados";
import {
  ACAO_CONSULTAR,
  acaoOferecida,
  etapaParaDecisao,
  pedeConsultaDeChamados,
  rpNaMensagem,
  type IdAcao,
  type RespostaAgente,
} from "./conversa";
import { auditar, carregarConversa, criarConversa, destravarEtapa, salvarConversa, travarEtapa, type Conversa } from "./conversas";
import { analisarMensagem } from "./ia";
import { decidirAcao } from "./orquestracao";
import type { Usuario } from "./perfil";
import { chamadoInterno, ehSti, rpValido } from "./permissoes";
import { SETORES, STATUS, STATUS_USUARIO, statusParaUsuario } from "./setores";
import { solicitarSincronizacaoCar } from "./sync-car";

/**
 * Orquestrador do atendimento (ConversationOrchestrator): mensagem → interpretação (IA ou regras) →
 * decisão (lib/orquestracao.ts) → próxima etapa da conversa, guardada no servidor.
 * As ações só são executadas se foram oferecidas nesta conversa, a quem é dono dela, com trava contra clique duplo.
 */

export type ResultadoAtendimento = { ok: true; resposta: RespostaAgente } | { ok: false; status: number; erro: string; campo?: "rp" };

const falha = (status: number, erro: string, campo?: "rp"): ResultadoAtendimento => ({ ok: false, status, erro, campo });

function montar(conversa: Conversa, r: Partial<RespostaAgente> & Pick<RespostaAgente, "texto" | "fonte">): RespostaAgente {
  return {
    conversaId: conversa.id,
    aviso: null,
    intencao: conversa.contexto.intencao ?? null,
    estado: conversa.contexto.estado,
    pendentes: [],
    acoes: conversa.contexto.acoes,
    protocolo: null,
    ...r,
  };
}

const autor = (u: Usuario | null) => ({ solicitante: u?.nome, solicitanteId: u?.id });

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

export async function processarMensagem(usuario: Usuario | null, conversaId: string | undefined, mensagem: string): Promise<ResultadoAtendimento> {
  const usuarioId = usuario?.id ?? null;
  const perfil = usuario?.perfil ?? null;
  const conversa = (await carregarConversa(conversaId, usuarioId)) ?? (await criarConversa(usuarioId, perfil));

  // Resposta à pergunta pendente: o RP escrito na mensagem vale como o campo preenchido.
  const rp = rpNaMensagem(conversa.contexto, mensagem);
  if (rp) return executarAcao(usuario, conversa.id, "informar_rp", { rp });

  if (pedeConsultaDeChamados(mensagem)) return { ok: true, resposta: await consultarChamados(usuario, conversa) };

  // Assunto novo (ou mudança de assunto): interpreta de novo.
  const analise = await analisarMensagem(mensagem);
  await auditar(conversa.id, usuarioId, "classificacao", {
    intencao: analise.intencao,
    fonte: analise.fonte,
    setor: analise.setor,
    prioridade: analise.prioridade,
    termo: analise.termo,
  });
  const acao = decidirAcao(analise, perfil);
  await auditar(conversa.id, usuarioId, "decisao", { acao: acao.tipo, setor: acao.setor, prioridade: acao.prioridade, perfil });

  const etapa = etapaParaDecisao(acao, analise, mensagem);
  let protocolo: string | null = null;
  if (acao.tipo === "abrir_chamado") {
    const chamado = await criarChamado({
      assunto: analise.assunto,
      descricao: mensagem,
      setor: analise.setor,
      prioridade: analise.prioridade,
      origem: "chat",
      classificadoPor: analise.fonte,
      interno: chamadoInterno(perfil),
      ...autor(usuario),
    });
    protocolo = chamado.id;
    etapa.contexto.protocolo = protocolo;
    await auditar(conversa.id, usuarioId, "acao_executada", { acao: "abrir_chamado", protocolo, setor: chamado.setor });
  }
  conversa.contexto = etapa.contexto;
  await salvarConversa(conversa);
  return {
    ok: true,
    resposta: montar(conversa, { texto: etapa.texto, aviso: etapa.aviso, fonte: analise.fonte, pendentes: etapa.pendentes, protocolo }),
  };
}

export async function executarAcao(
  usuario: Usuario | null,
  conversaId: string,
  id: Exclude<IdAcao, "responder">,
  valores: { rp?: string } = {},
): Promise<ResultadoAtendimento> {
  const usuarioId = usuario?.id ?? null;
  const conversa = await carregarConversa(conversaId, usuarioId);
  if (!conversa) return falha(404, "Conversa não encontrada. Comece uma nova mensagem.");

  const recusar = async (status: number, motivo: string, erro: string, campo?: "rp") => {
    await auditar(conversa.id, usuarioId, "acao_recusada", { acao: id, motivo });
    return falha(status, erro, campo);
  };

  if (id === "consultar_chamados") {
    if (!acaoOferecida(conversa.contexto, id)) return recusar(409, "nao_oferecida", "Essa ação não está disponível nesta etapa da conversa.");
    return { ok: true, resposta: await consultarChamados(usuario, conversa) };
  }

  // Clique repetido depois de concluído: devolve o mesmo chamado, sem abrir outro.
  if ((id === "informar_rp" || id === "falar_com_analista_car") && conversa.contexto.estado === "concluido" && conversa.contexto.protocolo) {
    return { ok: true, resposta: montar(conversa, { texto: "Esse chamado já foi aberto.", fonte: "sistema", protocolo: conversa.contexto.protocolo }) };
  }
  if (!acaoOferecida(conversa.contexto, id)) return recusar(409, "nao_oferecida", "Essa ação não está disponível nesta etapa da conversa.");

  const estadoAntes = conversa.contexto.estado;
  if (id === "informar_rp") {
    const rp = valores.rp?.trim() ?? "";
    if (!rpValido(rp)) {
      return recusar(400, "rp_invalido", rp ? "Use só números, como na etiqueta de patrimônio." : "Informe o RP para abrir o chamado.", "rp");
    }
  }
  if (!(await travarEtapa(conversa.id, estadoAntes))) {
    return recusar(409, "em_andamento", "Já estou cuidando desse pedido. Aguarde um instante.");
  }

  try {
    const ctx = conversa.contexto;
    if (id === "informar_rp") {
      const rp = valores.rp!.trim();
      const chamado = await criarChamado({
        assunto: ctx.assunto ?? "Equipamento com defeito",
        descricao: `Pedido feito pelo Assistente IA. Relato do usuário: ${ctx.relato ?? ""}`,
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
        descricao: `Pedido feito pelo Assistente IA. Relato do usuário: ${ctx.relato ?? "Erro no CAR"}`,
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
    conversa.contexto = { ...ctx, estado: "pop_car", acoes: [{ id: "falar_com_analista_car", rotulo: "Falar com analista (CSTI)" }] };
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
