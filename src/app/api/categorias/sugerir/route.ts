import { sessaoDaApi } from "@/lib/auth";
import { sugerirParaPendentes } from "@/lib/analise/classificar";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/** Até 500 chamados por vez: pode passar do tempo padrão de uma função na Vercel. */
export const maxDuration = 60;

/**
 * Sugere categoria para os chamados ainda sem nenhuma (até 500 por vez, os mais novos primeiro). Só STI. Não mexe em
 * chamado que alguém da STI já classificou ou de onde tirou a categoria. Tudo fica marcado como "sugerida".
 */
export async function POST(req: Request) {
  if (!(await permitir(`categorias-sugerir:${ipDaRequisicao(req)}`, 5, 60_000))) {
    return Response.json({ erro: "Aguarde um minuto antes de rodar de novo." }, { status: 429 });
  }
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    return Response.json(await sugerirParaPendentes(500));
  } catch (e) {
    console.error("[api/categorias/sugerir]", e);
    return Response.json({ erro: "Não foi possível sugerir agora." }, { status: 500 });
  }
}
