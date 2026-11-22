import { sessaoDaApi } from "@/lib/auth";
import { carregarParametros } from "@/lib/analise/parametros";
import { rotulos } from "@/lib/analise/servico";
import { listarChamados } from "@/lib/chamados";
import { ehSti } from "@/lib/permissoes";
import { PRIORIDADES, STATUS } from "@/lib/setores";

const DIA_MS = 86_400_000;
/** Hoje no horário de Cuiabá (AAAA-MM-DD). */
const hojeMT = (agora: number) => new Date(agora - 4 * 3_600_000).toISOString().slice(0, 10);

/** Opções dos filtros, período padrão (últimos 30 dias) e parâmetros das regras. Só STI. */
export async function GET() {
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    const agora = Date.now();
    const [nomes, parametros, chamados] = await Promise.all([rotulos(), carregarParametros(), listarChamados(sessao.usuario)]);
    // Analistas: quem da STI já assumiu chamados (nome e id; nada do solicitante).
    const responsaveis = [...new Map(chamados.filter((c) => c.responsavelId && c.responsavel).map((c) => [c.responsavelId!, c.responsavel!])).entries()]
      .map(([id, nome]) => ({ id, nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome));
    return Response.json(
      {
        periodoPadrao: { inicio: hojeMT(agora - 29 * DIA_MS), fim: hojeMT(agora) },
        sistemas: nomes.sistemas,
        tipos: nomes.tipos,
        categorias: nomes.categorias,
        setores: nomes.setores,
        status: Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.rotulo])),
        prioridades: Object.fromEntries(Object.entries(PRIORIDADES).map(([k, v]) => [k, v.rotulo])),
        origens: { chat: "Assistente IA", manual: "Chamado manual" },
        responsaveis,
        parametros,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    console.error("[api/inteligencia/opcoes]", e);
    return Response.json({ erro: "Não foi possível carregar os filtros agora." }, { status: 500 });
  }
}
