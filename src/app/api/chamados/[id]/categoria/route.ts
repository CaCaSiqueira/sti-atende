import { z } from "zod";
import { sessaoDaApi } from "@/lib/auth";
import { classificarPelaSti } from "@/lib/analise/classificar";
import { LIMITE_ALTERACOES } from "@/lib/categorias-api";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";
import { registrarEventoSeguranca } from "@/lib/eventos-seguranca";

const Entrada = z.object({ categoriaId: z.string().regex(/^[a-z0-9-]{2,40}$/).nullable() });

/**
 * A STI confirma, corrige ou tira a categoria técnica do chamado. Fica "validada" (ou sem categoria) e vai para o
 * histórico de classificação com o nome de quem fez. A sugestão automática não passa por cima depois.
 */
export async function PUT(req: Request, ctx: RouteContext<"/api/chamados/[id]/categoria">) {
  if (!(await permitir(`classificacao:${ipDaRequisicao(req)}`, LIMITE_ALTERACOES.vezes, LIMITE_ALTERACOES.janelaMs))) {
    return Response.json({ erro: "Muitas alterações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  try {
    // Perfil antes do formato (achado A-13): quem não é da STI não vê nem as regras do pedido.
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    const { id } = await ctx.params;
    if (!ehSti(sessao.usuario)) {
      await registrarEventoSeguranca({ tipo: "acesso_negado", usuarioId: sessao.usuario?.id, perfil: sessao.usuario?.perfil, rota: `/api/chamados/${id}/categoria`, metodo: "PUT", ip: ipDaRequisicao(req), detalhe: { motivo: "funcao_da_sti" } });
      return Response.json({ erro: "Só a equipe da STI classifica chamados." }, { status: 403 });
    }
    const entrada = Entrada.safeParse(await req.json().catch(() => null));
    if (!entrada.success) return Response.json({ erro: "Categoria inválida." }, { status: 400 });
    const r = await classificarPelaSti(id, entrada.data.categoriaId, sessao.usuario);
    return r.ok ? Response.json({ acao: r.acao }) : Response.json({ erro: r.erro }, { status: r.status });
  } catch (e) {
    console.error("[api/chamados/categoria]", e);
    return Response.json({ erro: "Não foi possível salvar a classificação agora." }, { status: 500 });
  }
}
