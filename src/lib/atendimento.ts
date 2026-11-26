import "server-only";
import { assuntoComServico, montarEsclarecimento, OUTRO_SISTEMA, resumoServico, type ResumoServico, type Servico } from "./catalogo";
import { carregarCatalogo } from "./catalogo-repo";
import { descricaoDoChamado, type ChamadoPreparado } from "./chamado-preparado";
import { criarChamado, listarChamados } from "./chamados";
import { recuperar, suspeitaNoConhecimento, type Recuperacao } from "./conhecimento";
import { carregarBase, carregarProcedimentos } from "./conhecimento-repo";
import {
  ACAO_CONSULTAR,
  acaoOferecida,
  etapaParaDecisao,
  etapaPerguntaErro,
  etapaProcedimento,
  etapaResumo,
  pedeConsultaDeChamados,
  precisaPerguntarErro,
  respostaDeEscolha,
  respostaDoChamado,
  rpNaMensagem,
  TEXTO_PROCEDIMENTO_EM_REVISAO,
  TEXTO_REPETIR_ESCOLHA,
  tipoDaResposta,
  type IdAcao,
  type RespostaAgente,
} from "./conversa";
import { sugerirAoCriar } from "./analise/classificar";
import { textoParaClassificar } from "./analise/classificacao";
import { atualizarAtendimento, iniciarAtendimento, type DadosAtendimento } from "./atendimentos";
import { auditar, carregarConversa, criarConversa, destravarEtapa, salvarConversa, travarEtapa, type Conversa } from "./conversas";
import { analisarEntrada, type AnaliseEntrada } from "./guardrails/entrada";
import { analisarMensagem, entenderProblema, type Analise, type ContextoChamada } from "./ia";
import { registrarEventos } from "./ia/eventos";
import { contextoDados } from "./ia/gateway";
import { registrarBuscaSemResultado, responderComConhecimento } from "./ia/resposta-fundamentada";
import { decidirAcao } from "./orquestracao";
import type { Usuario } from "./perfil";
import { chamadoInterno, ehSti, exigeRPNaAbertura, rpValido } from "./permissoes";
import { SETORES, STATUS, STATUS_USUARIO, statusParaUsuario } from "./setores";
import { PRAZO_SLA_HORAS } from "./sla";
import { solicitarSincronizacaoCar } from "./sync-car";

/**
 * Orquestrador do atendimento (ConversationOrchestrator): mensagem → interpretação (IA ou regras, com o
 * catálogo de serviços) → decisão (lib/orquestracao.ts) → próxima etapa da conversa, guardada no servidor.
 * Nenhum chamado é aberto sem o usuário ver e confirmar o resumo (chamado preparado). As ações só são
 * executadas se foram oferecidas nesta conversa, a quem é dono dela, com trava contra clique duplo.
 */

export type ResultadoAtendimento = { ok: true; resposta: RespostaAgente } | { ok: false; status: number; erro: string; campo?: "rp" };

export interface ValoresAcao {
  rp?: string;
  servico?: string;
  mensagemErro?: string;
  texto?: string;
}

type AcaoExecutavel = Exclude<IdAcao, "responder">;

const falha = (status: number, erro: string, campo?: "rp"): ResultadoAtendimento => ({ ok: false, status, erro, campo });

function montar(conversa: Conversa, r: Partial<RespostaAgente> & Pick<RespostaAgente, "texto" | "fonte">): RespostaAgente {
  const resposta: RespostaAgente = {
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
  return { ...resposta, tipoResposta: r.tipoResposta ?? tipoDaResposta(resposta) };
}

/** Conhecimento tirado pela autorização antes da pontuação: um evento por regra, com a quantidade (sem conteúdo). */
async function registrarBloqueios(u: Usuario | null, conversa: Conversa, r: Recuperacao): Promise<void> {
  const porRegra = new Map<string, number>();
  for (const b of r.bloqueados) porRegra.set(b.regra, (porRegra.get(b.regra) ?? 0) + 1);
  await registrarEventos(
    [...porRegra].map(([regra, total]) => ({
      interacaoId: conversa.id,
      conversaId: conversa.id,
      perfil: u?.perfil ?? null,
      contextoDados: contextoDados(u?.id ?? null),
      regra: regra as "REC-PERFIL" | "REC-SEMPERFIL" | "REC-DADOS",
      detalhe: { procedimentos: total },
    })),
  );
}

const autor = (u: Usuario | null) => ({ solicitante: u?.nome, solicitanteId: u?.id });

/** Quem está na conversa, para a política do AI Gateway (a conta decide se é demonstração, nunca o texto). */
const contextoIa = (u: Usuario | null, conversa: Conversa): ContextoChamada => ({ usuarioId: u?.id ?? null, perfil: u?.perfil ?? null, conversaId: conversa.id });

/**
 * Guardrails de entrada (valem com a IA ligada ou não): credencial sai do texto, dados pessoais são mascarados para
 * a IA e os registros, e cada achado vira evento de segurança (sem o texto).
 */
async function protegerEntrada(texto: string, u: Usuario | null, conversa: Conversa): Promise<AnaliseEntrada> {
  const r = analisarEntrada(texto, u?.perfil ?? null);
  await registrarEventos(
    r.achados.map((a) => ({ interacaoId: conversa.id, conversaId: conversa.id, perfil: u?.perfil ?? null, contextoDados: contextoDados(u?.id ?? null), regra: a.regra, detalhe: a.detalhe })),
  );
  return r;
}

/** Junta o aviso dos guardrails (ex.: senha retirada) ao aviso da etapa. */
function comAviso(r: ResultadoAtendimento, aviso: string | null): ResultadoAtendimento {
  if (!aviso || !r.ok) return r;
  return { ok: true, resposta: { ...r.resposta, aviso: r.resposta.aviso ? `${aviso} ${r.resposta.aviso}` : aviso } };
}

/** Registra no atendimento em curso (indicadores do agente). Uma pergunta a mais incrementa o contador. */
async function registrar(conversa: Conversa, d: DadosAtendimento & { maisUmaPergunta?: boolean }): Promise<void> {
  const { maisUmaPergunta, ...dados } = d;
  if (maisUmaPergunta) conversa.contexto.perguntas = (conversa.contexto.perguntas ?? 0) + 1;
  await atualizarAtendimento(conversa.contexto.atendimentoId, { ...dados, ...(maisUmaPergunta ? { perguntas: conversa.contexto.perguntas } : {}) });
}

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
 * Chamado preparado: pergunta a mensagem de erro (sistemas, uma vez), oferece um procedimento oficial da base
 * de conhecimento (se houver) e, por fim, mostra o resumo para confirmar. Grava a conversa no fim, o que também
 * libera a trava de uma ação em andamento.
 */
async function prepararChamado(usuario: Usuario | null, conversa: Conversa, catalogo: Servico[], fonte: RespostaAgente["fonte"]): Promise<RespostaAgente> {
  const ctx = conversa.contexto;
  const usuarioId = usuario?.id ?? null;
  const perfil = usuario?.perfil ?? null;
  const servico = ctx.servico ? (catalogo.find((s) => s.id === ctx.servico?.id) ?? null) : null;

  if (precisaPerguntarErro(ctx)) {
    const etapa = etapaPerguntaErro(ctx);
    conversa.contexto = etapa.contexto;
    await registrar(conversa, { maisUmaPergunta: true });
    await salvarConversa(conversa);
    return montar(conversa, { texto: etapa.texto, fonte });
  }

  // Recuperação com guardrails: autorização (perfil, contexto dos dados) ANTES da pontuação; o código escolhe.
  const textoDoProblema = [ctx.relato, ctx.mensagemErro, ...(ctx.complementos ?? [])].filter(Boolean).join(" ");
  const inicioBusca = performance.now();
  const base = await carregarBase();
  const acesso = { perfil, contextoDados: contextoDados(usuarioId) };
  const recuperacao = recuperar(textoDoProblema, servico, base.procedimentos, acesso, ctx.tentados ?? []);
  const msRecuperacao = performance.now() - inicioBusca;
  await registrarBloqueios(usuario, conversa, recuperacao);
  const rastro = {
    usuario,
    conversaId: conversa.id,
    atendimentoId: ctx.atendimentoId ?? null,
    contextoDados: acesso.contextoDados,
    servicoId: servico?.id ?? null,
    consulta: textoDoProblema,
    recuperacao,
    msRecuperacao,
  };
  const [escolhido] = recuperacao.candidatos;
  // Proteção da base (vale com a IA ligada ou não): procedimento com instrução suspeita ou orientação perigosa não é
  // mostrado. A orientação automática fica suspensa, o caso vai para atendimento humano e a STI revisa. O original
  // continua guardado (versões) para auditoria.
  const suspeita = escolhido ? suspeitaNoConhecimento(escolhido.procedimento) : null;
  if (escolhido && suspeita) {
    const p = escolhido.procedimento;
    await registrarEventos([
      { interacaoId: conversa.id, conversaId: conversa.id, perfil, contextoDados: acesso.contextoDados, regra: "CON-SUSPEITO", motivo: suspeita, detalhe: { procedimento: p.id, versao: p.versao ?? 1 } },
    ]);
    await auditar(conversa.id, usuarioId, "decisao", { acao: "suspender_procedimento", procedimento: p.id, versao: p.versao ?? 1, motivo: suspeita });
    conversa.contexto = { ...ctx, tentados: [...(ctx.tentados ?? []), p.id] };
    const preparado = await montarResumo(usuario, conversa, servico);
    const etapa = etapaResumo(conversa.contexto, preparado);
    conversa.contexto = etapa.contexto;
    await registrar(conversa, { tipoProblema: preparado.tipo, servicoId: preparado.sistema?.id ?? null });
    await salvarConversa(conversa);
    return montar(conversa, { texto: TEXTO_PROCEDIMENTO_EM_REVISAO, fonte: "sistema", resumo: preparado, tipoResposta: "encaminhamento_humano" });
  }
  if (escolhido) {
    // Resposta fundamentada: a IA só explica (se passar nos guardrails de saída); os passos são os do banco.
    // Qualquer erro na geração ou nos registros dela: procedimento literal (falha fechada) e evento.
    const rag = await responderComConhecimento({ ...rastro, relato: ctx.relato ?? "", mensagemErro: ctx.mensagemErro ?? null, complementos: ctx.complementos ?? [], sistema: servico?.nome ?? null }).catch(async (e) => {
      console.error("[rag] falha na resposta fundamentada; vale o procedimento literal:", e instanceof Error ? e.message : e);
      await registrarEventos([{ interacaoId: conversa.id, conversaId: conversa.id, perfil, contextoDados: acesso.contextoDados, regra: "OPE-FALHA-CONTROLE", motivo: "resposta_fundamentada", tarefa: "resposta_fundamentada" }]);
      return { tipo: "procedimento_literal" as const, explicacao: null, rastroId: null, validacao: null };
    });
    const etapa = etapaProcedimento({ ...ctx, tentados: [...(ctx.tentados ?? []), escolhido.procedimento.id] }, escolhido.procedimento);
    conversa.contexto = etapa.contexto;
    await registrar(conversa, { procedimentoId: escolhido.procedimento.id });
    await salvarConversa(conversa);
    await auditar(conversa.id, usuarioId, "decisao", {
      acao: "oferecer_procedimento",
      procedimento: escolhido.procedimento.id,
      termo: escolhido.termo,
      versao: escolhido.procedimento.versao ?? 1,
      tipo_resposta: rag.tipo,
      rastro: rag.rastroId,
    });
    return montar(conversa, { texto: rag.explicacao ?? etapa.texto, fonte: rag.explicacao ? "ia" : "sistema", procedimento: etapa.procedimento, tipoResposta: rag.tipo });
  }
  // A busca rodou (havia sistema) e nada autorizado e relevante foi encontrado, ou a base não pôde ser lida.
  const buscouPelaPrimeiraVez = servico !== null && !(ctx.tentados ?? []).length;
  if (servico !== null) await registrarBuscaSemResultado({ ...rastro, falhouBase: base.falhou });

  const preparado = await montarResumo(usuario, conversa, servico);
  const etapa = etapaResumo(ctx, preparado);
  conversa.contexto = etapa.contexto;
  await registrar(conversa, { tipoProblema: preparado.tipo, servicoId: preparado.sistema?.id ?? null });
  await salvarConversa(conversa);
  await auditar(conversa.id, usuarioId, "decisao", { acao: "mostrar_resumo", setor: preparado.setor, servico: preparado.sistema?.id ?? null, tipo: preparado.tipo });
  const tipoResposta = base.falhou ? "falha_tecnica" : buscouPelaPrimeiraVez ? "ausencia_conhecimento" : "encaminhamento_humano";
  return montar(conversa, { texto: etapa.texto, fonte, resumo: preparado, tipoResposta });
}

/** O resumo é exatamente o que vira chamado ao confirmar. O "Entendi assim" vem da IA ou das regras. */
async function montarResumo(usuario: Usuario | null, conversa: Conversa, servico: Servico | null): Promise<ChamadoPreparado> {
  const ctx = conversa.contexto;
  const complementos = ctx.complementos ?? [];
  const relato = ctx.relato?.trim() || ctx.assunto || "Pedido feito pelo Assistente IA.";
  const intencao = ctx.intencao ?? "desconhecido";
  const entendimento = await entenderProblema({ relato, mensagemErro: ctx.mensagemErro ?? null, complementos, sistema: servico?.nome ?? null, intencao }, contextoIa(usuario, conversa));
  const prioridade = ctx.prioridade ?? "baixa";
  return {
    assunto: assuntoComServico(ctx.assunto || relato.slice(0, 80), servico),
    sistema: servico ? { id: servico.id, nome: servico.nome } : null,
    descricao: [relato, ...complementos].join("\n"),
    mensagemErro: ctx.mensagemErro ?? null,
    entendimento: entendimento.entendimento,
    tipo: entendimento.tipo,
    tentativas: ctx.tentativas ?? [],
    setor: ctx.setor ?? "TRIAGEM",
    equipe: servico?.equipe ?? null,
    prioridade,
    prazoHoras: PRAZO_SLA_HORAS[prioridade],
    rp: ctx.rp ?? null,
  };
}

/** Da interpretação à próxima etapa: decide (orquestração), pergunta o que falta (catálogo) ou prepara o chamado. */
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
  // A mensagem de erro que o usuário já escreveu é guardada: não pergunta de novo.
  const mensagemErro = analise.mensagemErro ?? conversa.contexto.mensagemErro ?? null;
  const { atendimentoId, perguntas } = conversa.contexto;
  conversa.contexto = { ...etapa.contexto, mensagemErro, perguntouErro: Boolean(mensagemErro), atendimentoId, perguntas: perguntas ?? 0 };
  await registrar(conversa, {
    intencao: analise.intencao,
    servicoId: analise.servico?.id ?? null,
    ...(acao.tipo === "orientar_externo" ? { desfecho: "orientado" as const } : {}),
    maisUmaPergunta: acao.tipo === "esclarecer_servico" || acao.tipo === "pedir_rp",
  });
  if (acao.tipo === "abrir_chamado") return prepararChamado(usuario, conversa, catalogo, analise.fonte);
  await salvarConversa(conversa);
  return montar(conversa, { texto: etapa.texto, aviso: etapa.aviso, fonte: analise.fonte, pendentes: etapa.pendentes });
}

export async function processarMensagem(usuario: Usuario | null, conversaId: string | undefined, texto: string): Promise<ResultadoAtendimento> {
  const usuarioId = usuario?.id ?? null;
  const perfil = usuario?.perfil ?? null;
  const conversa = (await carregarConversa(conversaId, usuarioId)) ?? (await criarConversa(usuarioId, perfil));

  // Guardrails de entrada: valem para tudo o que vem a seguir, com a IA ligada ou não.
  const entrada = await protegerEntrada(texto, usuario, conversa);
  if (entrada.respostaFixa) return { ok: true, resposta: montar(conversa, { texto: entrada.respostaFixa, fonte: "sistema", aviso: entrada.aviso }) };
  return comAviso(await atender(usuario, conversa, entrada.textoSeguro), entrada.aviso);
}

async function atender(usuario: Usuario | null, conversa: Conversa, mensagem: string): Promise<ResultadoAtendimento> {
  const usuarioId = usuario?.id ?? null;
  const perfil = usuario?.perfil ?? null;
  const catalogo = await carregarCatalogo();

  // Resposta à pergunta pendente: o RP escrito na mensagem vale como o campo preenchido.
  const rp = rpNaMensagem(conversa.contexto, mensagem);
  if (rp) return executarNaConversa(usuario, conversa, "informar_rp", { rp });

  // Resposta escrita a "em qual sistema/módulo?": vale como o botão.
  const escolha = respostaDeEscolha(conversa.contexto, mensagem, catalogo);
  if (escolha === "repetir") return { ok: true, resposta: montar(conversa, { texto: TEXTO_REPETIR_ESCOLHA, fonte: "sistema" }) };
  if (escolha) return executarNaConversa(usuario, conversa, "escolher_servico", { servico: escolha.servico });

  // Chamado preparado: mensagem de erro, "resolveu?", confirmar, cancelar ou acrescentar ao resumo.
  const doChamado = respostaDoChamado(conversa.contexto, mensagem, catalogo);
  if (doChamado) return executarNaConversa(usuario, conversa, doChamado.acao, doChamado.valores ?? {});

  if (pedeConsultaDeChamados(mensagem)) return { ok: true, resposta: await consultarChamados(usuario, conversa) };

  // Assunto novo (ou mudança de assunto): começa do zero e interpreta de novo.
  const analise = await analisarMensagem(mensagem, catalogo, contextoIa(usuario, conversa));
  await auditar(conversa.id, usuarioId, "classificacao", {
    intencao: analise.intencao,
    fonte: analise.fonte,
    setor: analise.setor,
    prioridade: analise.prioridade,
    termo: analise.termo,
    servico: analise.servico?.id ?? null,
    aproximado: analise.aproximado,
    mensagemErro: Boolean(analise.mensagemErro),
  });
  const atendimentoId = await iniciarAtendimento(conversa.id, perfil, {
    intencao: analise.intencao,
    servicoId: analise.servico?.id ?? null,
    fonte: analise.fonte,
    contextoDados: contextoDados(usuarioId),
  });
  conversa.contexto = { estado: conversa.contexto.estado, acoes: conversa.contexto.acoes, atendimentoId, perguntas: 0 };
  const resumo = resumoServico(catalogo, analise.servico, perfil);
  return { ok: true, resposta: await avancar(usuario, conversa, analise, mensagem, catalogo, resumo) };
}

/** Texto depois de escolher o sistema que não precisa de mais nada (vai para o chamado preparado). */
function textoDaEscolha(escolhido: Servico | null): string | null {
  if (!escolhido) return "Certo, outro sistema.";
  return escolhido.intencao === "sistemas" ? `Certo: ${escolhido.nome}.` : null;
}

const ACOES_SEM_TRAVA: AcaoExecutavel[] = ["consultar_chamados"];

export async function executarAcao(usuario: Usuario | null, conversaId: string, id: AcaoExecutavel, entrada: ValoresAcao = {}): Promise<ResultadoAtendimento> {
  const conversa = await carregarConversa(conversaId, usuario?.id ?? null);
  if (!conversa) return falha(404, "Conversa não encontrada. Comece uma nova mensagem.");
  // Texto livre das ações (mensagem de erro, complemento do resumo) passa pelos mesmos guardrails de entrada.
  let aviso: string | null = null;
  const valores: ValoresAcao = { ...entrada };
  for (const campo of ["mensagemErro", "texto"] as const) {
    const v = valores[campo];
    if (!v) continue;
    const r = await protegerEntrada(v, usuario, conversa);
    valores[campo] = r.textoSeguro;
    aviso ??= r.aviso;
  }
  return comAviso(await executarNaConversa(usuario, conversa, id, valores), aviso);
}

async function executarNaConversa(usuario: Usuario | null, conversa: Conversa, id: AcaoExecutavel, valores: ValoresAcao): Promise<ResultadoAtendimento> {
  const usuarioId = usuario?.id ?? null;
  const perfil = usuario?.perfil ?? null;

  const recusar = async (status: number, motivo: string, erro: string, campo?: "rp") => {
    await auditar(conversa.id, usuarioId, "acao_recusada", { acao: id, motivo, ...(id === "escolher_servico" ? { servico: valores.servico ?? null } : {}) });
    if (motivo === "nao_oferecida" || motivo === "em_andamento") {
      await registrarEventos([{ interacaoId: conversa.id, conversaId: conversa.id, perfil, contextoDados: contextoDados(usuarioId), regra: "ACA-RECUSADA", resultado: "recusado", motivo, detalhe: { acao: id } }]);
    }
    return falha(status, erro, campo);
  };

  if (ACOES_SEM_TRAVA.includes(id)) {
    if (!acaoOferecida(conversa.contexto, id)) return recusar(409, "nao_oferecida", "Essa ação não está disponível nesta etapa da conversa.");
    return { ok: true, resposta: await consultarChamados(usuario, conversa) };
  }

  // Clique repetido depois de aberto: devolve o mesmo chamado, sem abrir outro.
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
  if (id === "informar_mensagem_erro" && !valores.mensagemErro?.trim()) return recusar(400, "mensagem_vazia", "Escreva a mensagem de erro.");
  if (id === "complementar_chamado" && !valores.texto?.trim()) return recusar(400, "texto_vazio", "Escreva o que quer acrescentar.");
  const catalogo = await carregarCatalogo();
  const escolhido = id === "escolher_servico" && valores.servico !== OUTRO_SISTEMA.id ? (catalogo.find((s) => s.id === valores.servico && s.ativo) ?? null) : null;
  if (id === "escolher_servico" && valores.servico !== OUTRO_SISTEMA.id && !escolhido) {
    return recusar(409, "servico_indisponivel", "Essa opção não está mais disponível. Escreva o problema de novo, por favor.");
  }
  if (!(await travarEtapa(conversa.id, estadoAntes))) {
    return recusar(409, "em_andamento", "Já estou cuidando desse pedido. Aguarde um instante.");
  }

  const executada = (detalhe: Record<string, unknown> = {}) => auditar(conversa.id, usuarioId, "acao_executada", { acao: id, ...detalhe });

  try {
    const ctx = conversa.contexto;

    if (id === "escolher_servico") {
      // "Não sei o módulo" escolhe o próprio sistema principal: segue com ele, sem perguntar de novo.
      const naoSabeModulo = escolhido !== null && ctx.esclarecendo === escolhido.id;
      const resumo: ResumoServico | null = !escolhido
        ? { id: OUTRO_SISTEMA.id, nome: OUTRO_SISTEMA.rotulo, modulos: 0 }
        : naoSabeModulo
          ? { id: escolhido.id, nome: escolhido.nome, modulos: 0 }
          : resumoServico(catalogo, escolhido, perfil);
      await executada({ servico: valores.servico });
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
        mensagemErro: ctx.mensagemErro ?? null,
      };
      return { ok: true, resposta: await avancar(usuario, conversa, analise, ctx.relato ?? "", catalogo, resumo) };
    }

    if (id === "informar_rp") {
      // Com o RP, o chamado de equipamento vai para o resumo (o usuário confirma antes de abrir).
      conversa.contexto = { ...ctx, rp: valores.rp!.trim() };
      await executada();
      return { ok: true, resposta: await prepararChamado(usuario, conversa, catalogo, "sistema") };
    }

    if (id === "falar_com_analista_car") {
      const car = catalogo.find((s) => s.intencao === "pop_car" && s.ativo);
      conversa.contexto = {
        ...ctx,
        assunto: "Erro no CAR: atendimento com analista",
        relato: ctx.relato || "Erro no CAR",
        setor: car?.setor ?? "CSTI",
        prioridade: car?.prioridade ?? ctx.prioridade ?? "media",
        servico: ctx.servico ?? (car ? { id: car.id, nome: car.nome } : null),
      };
      await executada();
      return { ok: true, resposta: await prepararChamado(usuario, conversa, catalogo, "sistema") };
    }

    if (id === "informar_mensagem_erro" || id === "sem_mensagem_erro") {
      conversa.contexto = { ...ctx, perguntouErro: true, mensagemErro: id === "informar_mensagem_erro" ? valores.mensagemErro!.trim() : null };
      await executada();
      return { ok: true, resposta: await prepararChamado(usuario, conversa, catalogo, "sistema") };
    }

    if (id === "procedimento_resolveu") {
      conversa.contexto = { ...ctx, estado: "concluido", procedimentoAtual: null, acoes: [] };
      await registrar(conversa, { desfecho: "resolvido_procedimento", procedimentoId: ctx.procedimentoAtual ?? null });
      await salvarConversa(conversa);
      await executada({ procedimento: ctx.procedimentoAtual ?? null });
      return { ok: true, resposta: montar(conversa, { texto: "Que bom que resolveu! Se precisar de novo, é só escrever.", fonte: "sistema" }) };
    }

    if (id === "procedimento_nao_resolveu") {
      const procedimento = (await carregarProcedimentos()).find((p) => p.id === ctx.procedimentoAtual);
      const tentativa = procedimento ? `procedimento “${procedimento.titulo}” (${procedimento.fonte}): não resolveu` : "procedimento oficial: não resolveu";
      conversa.contexto = { ...ctx, procedimentoAtual: null, tentativas: [...(ctx.tentativas ?? []), tentativa] };
      await executada({ procedimento: ctx.procedimentoAtual ?? null });
      return { ok: true, resposta: await prepararChamado(usuario, conversa, catalogo, "sistema") };
    }

    if (id === "complementar_chamado") {
      conversa.contexto = { ...ctx, complementos: [...(ctx.complementos ?? []), valores.texto!.trim()] };
      const servico = ctx.servico ? (catalogo.find((s) => s.id === ctx.servico?.id) ?? null) : null;
      const preparado = await montarResumo(usuario, conversa, servico);
      const etapa = etapaResumo(conversa.contexto, preparado);
      conversa.contexto = etapa.contexto;
      await salvarConversa(conversa);
      await executada();
      return { ok: true, resposta: montar(conversa, { texto: "Acrescentei ao resumo. Confira de novo:", fonte: "sistema", resumo: preparado }) };
    }

    if (id === "cancelar_chamado") {
      conversa.contexto = { ...ctx, estado: "concluido", preparado: null, acoes: [] };
      await registrar(conversa, { desfecho: "cancelado" });
      await salvarConversa(conversa);
      await executada();
      return { ok: true, resposta: montar(conversa, { texto: "Tudo bem, não abri o chamado. Se mudar de ideia, é só descrever o problema de novo.", fonte: "sistema" }) };
    }

    if (id === "confirmar_chamado") {
      const p = ctx.preparado;
      if (!p) throw new Error("Resumo do chamado não encontrado na conversa.");
      // Regra de negócio no servidor: equipamento da SEMA só abre com o RP.
      if (exigeRPNaAbertura(perfil, p.setor) && !p.rp) throw new Error("Chamado de equipamento sem RP.");
      const chamado = await criarChamado({
        assunto: p.assunto,
        descricao: descricaoDoChamado(p),
        setor: p.setor,
        prioridade: p.prioridade,
        origem: "chat",
        classificadoPor: ctx.fonte ?? "regras",
        interno: chamadoInterno(perfil),
        rpEquipamento: p.rp ?? undefined,
        servicoId: p.sistema?.id ?? null,
        tipoProblema: p.tipo,
        mensagemErro: p.mensagemErro,
        conversaId: conversa.id,
        contextoDados: contextoDados(usuarioId),
        ...autor(usuario),
      });
      // Categoria técnica sugerida pelas regras (só o relato do usuário; a STI confirma depois).
      await sugerirAoCriar({ id: chamado.id, texto: textoParaClassificar(p.assunto, p.descricao, p.mensagemErro), servicoId: p.sistema?.id ?? null });
      conversa.contexto = { ...ctx, estado: "concluido", protocolo: chamado.id, acoes: [ACAO_CONSULTAR] };
      await registrar(conversa, { desfecho: "chamado_aberto", chamadoId: chamado.id, tipoProblema: p.tipo });
      await salvarConversa(conversa);
      await executada({ protocolo: chamado.id, setor: chamado.setor, servico: p.sistema?.id ?? null });
      const texto = p.rp ? `Chamado aberto para a ${SETORES[chamado.setor].sigla} com o RP ${p.rp}.` : `Chamado aberto para a ${SETORES[chamado.setor].sigla}.`;
      return { ok: true, resposta: montar(conversa, { texto, fonte: "sistema", protocolo: chamado.id }) };
    }

    // solicitar_sincronizacao_car: a regra de 24h é decidida no banco (lib/sync-car.ts).
    const r = await solicitarSincronizacaoCar(usuarioId ?? `conversa:${conversa.id}`);
    conversa.contexto = { ...ctx, estado: "pop_car", acoes: ctx.acoes.filter((a) => a.id === "falar_com_analista_car") };
    if (r.aceita) await registrar(conversa, { desfecho: "sincronizacao_car" });
    await salvarConversa(conversa);
    await executada({ aceita: r.aceita, ...(r.aceita ? { status: r.status, simulacao: r.simulacao } : {}), liberaEm: new Date(r.liberaEm).toISOString() });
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
