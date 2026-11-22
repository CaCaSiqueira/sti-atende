import { sessaoDaApi } from "@/lib/auth";
import { EntradaConsulta, consultarAnalise } from "@/lib/analise/servico";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/**
 * Inteligência de Chamados (só STI, vendo tudo): filtros tipados → cartões, gráficos e tabela calculados sobre
 * o mesmo conjunto de chamados. Período máximo de 2 anos e até 5.000 chamados por consulta.
 */
export async function POST(req: Request) {
  if (!(await permitir(`inteligencia:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitas consultas em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = EntradaConsulta.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: entrada.error.issues[0]?.message ?? "Consulta inválida." }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    return Response.json(await consultarAnalise(entrada.data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[api/inteligencia/consulta]", e);
    return Response.json({ erro: "Não foi possível consultar os indicadores agora." }, { status: 500 });
  }
}
