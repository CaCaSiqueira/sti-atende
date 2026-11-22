import { z } from "zod";
import { sessaoDaApi } from "@/lib/auth";
import { sugerirCategoria } from "@/lib/analise/classificacao";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { listarCategorias } from "@/lib/categorias-repo";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

const Entrada = z.object({
  texto: z.string().trim().min(1).max(1000),
  servicoId: z.string().regex(/^[a-z0-9-]{2,40}$/).nullable(),
});

export interface ResultadoTesteCategoria {
  categoria: { id: string; nome: string } | null;
  termo: string | null;
  aproximado: boolean;
  confianca: number | null;
}

/**
 * "Testar a sugestão" (só STI): que categoria as regras SALVAS sugeririam para um relato. Não grava nada e não usa IA.
 */
export async function POST(req: Request) {
  if (!(await permitir(`categorias-teste:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitos testes em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Escreva um relato para testar." }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const [categorias, catalogo] = await Promise.all([listarCategorias(), listarCatalogo()]);
    const servico = entrada.data.servicoId ? (catalogo.find((s) => s.id === entrada.data.servicoId) ?? null) : null;
    const s = sugerirCategoria(entrada.data.texto, servico, categorias);
    const resultado: ResultadoTesteCategoria = s
      ? { categoria: { id: s.categoria.id, nome: s.categoria.nome }, termo: s.termo, aproximado: s.aproximado, confianca: s.confianca }
      : { categoria: null, termo: null, aproximado: false, confianca: null };
    return Response.json(resultado);
  } catch (e) {
    console.error("[api/categorias/testar]", e);
    return Response.json({ erro: "Não foi possível testar agora." }, { status: 500 });
  }
}
