import { sessaoDaApi } from "@/lib/auth";
import { EntradaConsulta, consultarEfetividade } from "@/lib/analise/servico";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/** Aba "Assistente IA" da Inteligência de Chamados (só STI): efetividade do agente com os filtros da tela. */
export async function POST(req: Request) {
  if (!(await permitir(`inteligencia-agente:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitas consultas em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = EntradaConsulta.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: entrada.error.issues[0]?.message ?? "Filtros inválidos." }, { status: 400 });
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    return Response.json(await consultarEfetividade(entrada.data.filtros), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[api/inteligencia/agente]", e);
    return Response.json({ erro: "Não foi possível calcular agora." }, { status: 500 });
  }
}
