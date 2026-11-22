import { sessaoDaApi } from "@/lib/auth";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { validarProcedimento } from "@/lib/conhecimento";
import { EntradaProcedimento, erroDeFormato, procedimentoDaEntrada } from "@/lib/conhecimento-api";
import { gravarProcedimento } from "@/lib/conhecimento-repo";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Edita um procedimento (só STI). Não existe excluir: desativar tira do atendimento. Vale em até 30 segundos. */
export async function PUT(req: Request, ctx: RouteContext<"/api/conhecimento/[id]">) {
  if (!(await permitir(`conhecimento:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitas alterações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = EntradaProcedimento.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: erroDeFormato(entrada.error) }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const { id } = await ctx.params;
    if (!ID.test(id)) return Response.json({ erro: "Procedimento não encontrado." }, { status: 404 });
    const procedimento = procedimentoDaEntrada(id, entrada.data);
    const erros = validarProcedimento(procedimento, await listarCatalogo());
    if (erros.length) return Response.json({ erro: erros[0], erros }, { status: 400 });

    const r = await gravarProcedimento(procedimento, sessao.usuario?.id ?? null);
    return r.ok ? Response.json({ procedimento: r.procedimento }) : Response.json({ erro: r.erro }, { status: r.status });
  } catch (e) {
    console.error("[api/conhecimento PUT]", e);
    return Response.json({ erro: "Não foi possível salvar agora." }, { status: 500 });
  }
}
