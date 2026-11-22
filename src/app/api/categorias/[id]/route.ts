import { sessaoDaApi } from "@/lib/auth";
import { validarCategoria } from "@/lib/analise/classificacao";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { EntradaCategoria, LIMITE_ALTERACOES, categoriaDaEntrada, erroDeFormato } from "@/lib/categorias-api";
import { gravarCategoria, listarCategorias } from "@/lib/categorias-repo";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/**
 * Edita uma categoria (só STI). Não existe excluir: desativar tira a categoria das sugestões e da escolha, e mantém
 * os chamados já classificados e o histórico. Vale para as sugestões em até 30 segundos (cache por instância).
 */
export async function PUT(req: Request, ctx: RouteContext<"/api/categorias/[id]">) {
  if (!(await permitir(`categorias:${ipDaRequisicao(req)}`, LIMITE_ALTERACOES.vezes, LIMITE_ALTERACOES.janelaMs))) {
    return Response.json({ erro: "Muitas alterações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = EntradaCategoria.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: erroDeFormato(entrada.error) }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const { id } = await ctx.params;
    const [categorias, catalogo] = await Promise.all([listarCategorias(), listarCatalogo()]);
    if (!categorias.some((c) => c.id === id)) return Response.json({ erro: "Categoria não encontrada." }, { status: 404 });
    const categoria = categoriaDaEntrada(id, entrada.data);
    const erros = validarCategoria(categoria, catalogo);
    if (erros.length) return Response.json({ erro: erros[0], erros }, { status: 400 });

    const r = await gravarCategoria(categoria, false, sessao.usuario?.id ?? null);
    return r.ok ? Response.json({ categoria: r.categoria }) : Response.json({ erro: r.erro }, { status: r.status });
  } catch (e) {
    console.error("[api/categorias PUT]", e);
    return Response.json({ erro: "Não foi possível salvar agora." }, { status: 500 });
  }
}
