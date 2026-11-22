import { z } from "zod";
import { executarAcao } from "@/lib/atendimento";
import { sessaoDaApi } from "@/lib/auth";
import { ipDaRequisicao, permitir } from "@/lib/limite";

const Entrada = z.object({
  conversaId: z.string().uuid(),
  acao: z.enum([
    "escolher_servico",
    "informar_rp",
    "solicitar_sincronizacao_car",
    "falar_com_analista_car",
    "consultar_chamados",
    "informar_mensagem_erro",
    "sem_mensagem_erro",
    "procedimento_resolveu",
    "procedimento_nao_resolveu",
    "complementar_chamado",
    "confirmar_chamado",
    "cancelar_chamado",
  ]),
  valores: z
    .object({
      rp: z.string().max(40).optional(),
      /** Opção escolhida em "em qual sistema/módulo?" (código do catálogo ou "outro"). */
      servico: z.string().regex(/^[a-z0-9-]{2,40}$/).optional(),
      /** Mensagem de erro escrita pelo usuário (etapa "aparece alguma mensagem?"). */
      mensagemErro: z.string().trim().max(500).optional(),
      /** O que o usuário acrescenta ao resumo do chamado. */
      texto: z.string().trim().max(1000).optional(),
    })
    .optional(),
});

/**
 * Executa um botão da conversa. O servidor confere: a conversa é de quem chama, a ação foi oferecida
 * na última resposta e não está em andamento (clique duplo não abre dois chamados). Tudo vai para a auditoria.
 */
export async function POST(req: Request) {
  if (!(await permitir(`acao:${ipDaRequisicao(req)}`, 20, 60_000))) {
    return Response.json({ erro: "Muitas ações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Ação inválida." }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    const { conversaId, acao, valores } = entrada.data;
    const r = await executarAcao(sessao.usuario, conversaId, acao, valores);
    return r.ok ? Response.json(r.resposta) : Response.json({ erro: r.erro, campo: r.campo }, { status: r.status });
  } catch (e) {
    console.error("[api/chat/acao]", e);
    return Response.json({ erro: "Não foi possível concluir agora. Tente novamente." }, { status: 500 });
  }
}
