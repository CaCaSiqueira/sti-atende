import { sessaoDaApi } from "@/lib/auth";
import { buscarChamados } from "@/lib/chamados";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { EntradaLista, visaoUsuario } from "@/lib/lista-chamados";
import { ehSti } from "@/lib/permissoes";

/**
 * Consulta de Chamados (STI: todos, com filtros) e Meus Chamados (usuário: só os próprios, na visão simplificada),
 * em páginas de 50, com a busca feita no banco.
 * POST desde a Sprint 24.2 (achado A-25; ASVS V14.2.1): o termo de busca (que pode ser nome ou RP) vai no corpo, não
 * no endereço, que fica nos logs do servidor.
 */
export async function POST(req: Request) {
  if (!(await permitir(`chamados-lista:${ipDaRequisicao(req)}`, 60, 60_000))) {
    return Response.json({ erro: "Muitas buscas em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  // Corpo obrigatório e em JSON de objeto: malformado é recusado (não vira "sem filtros").
  const corpo: unknown = await req.json().catch(() => undefined);
  if (corpo === null || typeof corpo !== "object" || Array.isArray(corpo)) return Response.json({ erro: "Filtros inválidos." }, { status: 400 });
  const entrada = EntradaLista.safeParse(corpo);
  if (!entrada.success) return Response.json({ erro: "Filtros inválidos." }, { status: 400 });
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    const pagina = await buscarChamados(sessao.usuario, entrada.data);
    const resultado = ehSti(sessao.usuario) ? pagina : { ...pagina, chamados: pagina.chamados.map(visaoUsuario) };
    return Response.json(resultado, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[api/chamados/lista]", e);
    return Response.json({ erro: "Não foi possível buscar os chamados agora." }, { status: 500 });
  }
}
