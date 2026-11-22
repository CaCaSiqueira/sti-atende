import { sessaoDaApi } from "@/lib/auth";
import { validarCategoria } from "@/lib/analise/classificacao";
import { gerarId } from "@/lib/catalogo";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { EntradaCategoria, LIMITE_ALTERACOES, categoriaDaEntrada, erroDeFormato } from "@/lib/categorias-api";
import { gravarCategoria, listarCategorias } from "@/lib/categorias-repo";
import { contarPorCategoria } from "@/lib/chamados";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/** Códigos que não podem virar categoria porque já são rotas desta API. */
const RESERVADOS = ["testar", "sugerir"];

/** Categorias (inclui desativadas) e quantos chamados cada uma tem. Só a equipe da STI (o proxy também barra). */
export async function GET() {
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    const [categorias, uso] = await Promise.all([listarCategorias(), contarPorCategoria()]);
    return Response.json({ categorias, uso }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[api/categorias]", e);
    return Response.json({ erro: "Não foi possível ler as categorias agora." }, { status: 500 });
  }
}

/** Nova categoria técnica. O código vem do nome; as regras de lib/analise/classificacao.ts são conferidas. */
export async function POST(req: Request) {
  if (!(await permitir(`categorias:${ipDaRequisicao(req)}`, LIMITE_ALTERACOES.vezes, LIMITE_ALTERACOES.janelaMs))) {
    return Response.json({ erro: "Muitas alterações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = EntradaCategoria.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: erroDeFormato(entrada.error) }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const [categorias, catalogo] = await Promise.all([listarCategorias(), listarCatalogo()]);
    const categoria = categoriaDaEntrada(gerarId(entrada.data.nome, [...categorias.map((c) => c.id), ...RESERVADOS]), entrada.data);
    const erros = validarCategoria(categoria, catalogo);
    if (erros.length) return Response.json({ erro: erros[0], erros }, { status: 400 });

    const r = await gravarCategoria(categoria, true, sessao.usuario?.id ?? null);
    return r.ok ? Response.json({ categoria: r.categoria }, { status: 201 }) : Response.json({ erro: r.erro }, { status: r.status });
  } catch (e) {
    console.error("[api/categorias POST]", e);
    return Response.json({ erro: "Não foi possível salvar agora." }, { status: 500 });
  }
}
