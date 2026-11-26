import { z } from "zod";
import { sugerirAoCriar } from "@/lib/analise/classificar";
import { textoParaClassificar } from "@/lib/analise/classificacao";
import { sessaoDaApi } from "@/lib/auth";
import { carregarCatalogo } from "@/lib/catalogo-repo";
import { criarChamado } from "@/lib/chamados";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { MENSAGEM_RP_OBRIGATORIO, RP_REGEX, aceitaRPNaAbertura, chamadoInterno, exigeRPNaAbertura } from "@/lib/permissoes";
import { ehProblemaDoCidadao, orientacaoExterno } from "@/lib/orquestracao";
import { classificar, rotearIntencao } from "@/lib/roteamento";
import type { Prioridade } from "@/types/chamado";
import { contextoDados } from "@/lib/ia/gateway";

// Mesma prioridade que o SLA aplica quando a IA/regras chegam ao setor.
const PRIORIDADE_POR_CATEGORIA: Record<"CSTI" | "GATI" | "INFRA", Prioridade> = {
  CSTI: rotearIntencao("sistemas").prioridade,
  GATI: rotearIntencao("hardware").prioridade,
  INFRA: rotearIntencao("infraestrutura").prioridade,
};

const Entrada = z.object({
  assunto: z.string().trim().min(1).max(200),
  descricao: z.string().trim().min(10).max(4000),
  categoria: z.enum(["CSTI", "GATI", "INFRA"]).optional(),
  rp: z.string().trim().regex(RP_REGEX, "Use só números.").optional(),
  /** Chamado aberto pelo chat (depois de pedir o RP): guarda a origem e quem classificou. */
  origem: z.enum(["manual", "chat"]).optional(),
  classificadoPor: z.enum(["ia", "regras"]).optional(),
  /** Sistema afetado (serviço do catálogo), opcional. */
  servico: z.string().regex(/^[a-z0-9-]{2,40}$/).optional(),
});

/** Abertura manual (formulário) ou pedido de analista vindo do chat. Os prints vão depois, em /api/chamados/[id]/anexos. */
export async function POST(req: Request) {
  if (!(await permitir(`chamados:${ipDaRequisicao(req)}`, 10, 60_000))) {
    return Response.json({ erro: "Muitas solicitações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }

  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) {
    return Response.json({ erro: "Dados inválidos.", campos: entrada.error.flatten().fieldErrors }, { status: 400 });
  }
  const { assunto, descricao, categoria, rp, origem, classificadoPor, servico } = entrada.data;

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    const { usuario } = sessao;
    const perfil = usuario?.perfil ?? null;

    // Sistema afetado: tem de ser um serviço ativo do catálogo que o perfil vê.
    const doCatalogo = servico ? (await carregarCatalogo()).find((s) => s.id === servico && s.ativo && (perfil === null || s.publico.includes(perfil))) : undefined;
    if (servico && !doCatalogo) return Response.json({ erro: "Sistema afetado inválido.", campos: { servico: ["Escolha um sistema da lista."] } }, { status: 400 });

    // Categoria escolhida pelo usuário prevalece; depois, o sistema afetado (catálogo); senão, as regras de SLA classificam.
    const auto = classificar(`${assunto} ${descricao}`);
    const setor = categoria ?? doCatalogo?.setor ?? auto.setor;
    const prioridade = categoria ? PRIORIDADE_POR_CATEGORIA[categoria] : (doCatalogo?.prioridade ?? auto.prioridade);
    // Equipamento e internet do cidadão não são atendidos pela SEMA: orienta, sem chamado.
    if (ehProblemaDoCidadao(perfil, setor)) {
      return Response.json({ erro: orientacaoExterno(setor), orientacao: true }, { status: 400 });
    }
    if (rp && !aceitaRPNaAbertura(perfil, setor)) {
      return Response.json({ erro: "O RP do equipamento vale só para chamados de hardware de usuários internos." }, { status: 400 });
    }
    if (!rp && exigeRPNaAbertura(perfil, setor)) {
      return Response.json({ erro: MENSAGEM_RP_OBRIGATORIO, campos: { rp: [MENSAGEM_RP_OBRIGATORIO] } }, { status: 400 });
    }

    const chamado = await criarChamado({
      assunto,
      descricao,
      setor,
      prioridade,
      origem: origem ?? "manual",
      classificadoPor: origem === "chat" && classificadoPor ? classificadoPor : categoria ? "usuario" : "regras",
      interno: chamadoInterno(perfil),
      rpEquipamento: rp,
      solicitante: usuario?.nome,
      solicitanteId: usuario?.id,
      servicoId: doCatalogo?.id ?? null,
      contextoDados: contextoDados(usuario?.id ?? null),
    });
    await sugerirAoCriar({ id: chamado.id, texto: textoParaClassificar(assunto, descricao, null), servicoId: doCatalogo?.id ?? null });
    return Response.json({ protocolo: chamado.id, setor: chamado.setor, classificadoAutomaticamente: !categoria && !doCatalogo }, { status: 201 });
  } catch (e) {
    console.error("[api/chamados]", e);
    return Response.json({ erro: "Não foi possível abrir o chamado agora." }, { status: 500 });
  }
}
