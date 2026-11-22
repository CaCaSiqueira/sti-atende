import { sessaoDaApi } from "@/lib/auth";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { validarProcedimento } from "@/lib/conhecimento";
import { EntradaProcedimento, erroDeFormato, procedimentoDaEntrada } from "@/lib/conhecimento-api";
import { gravarProcedimento, listarProcedimentos } from "@/lib/conhecimento-repo";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/** Procedimentos da base de conhecimento (inclui desativados). Só a equipe da STI (o proxy também barra). */
export async function GET() {
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    return Response.json({ procedimentos: await listarProcedimentos() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[api/conhecimento]", e);
    return Response.json({ erro: "Não foi possível ler a base de conhecimento agora." }, { status: 500 });
  }
}

/** Novo procedimento oficial (com a fonte). As regras de lib/conhecimento.ts são conferidas antes de gravar. */
export async function POST(req: Request) {
  if (!(await permitir(`conhecimento:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitas alterações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = EntradaProcedimento.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: erroDeFormato(entrada.error) }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const procedimento = procedimentoDaEntrada("", entrada.data);
    const erros = validarProcedimento(procedimento, await listarCatalogo());
    if (erros.length) return Response.json({ erro: erros[0], erros }, { status: 400 });

    // Sem id: o banco gera um novo.
    const r = await gravarProcedimento({ ...procedimento, id: undefined }, sessao.usuario?.id ?? null);
    return r.ok ? Response.json({ procedimento: r.procedimento }, { status: 201 }) : Response.json({ erro: r.erro }, { status: r.status });
  } catch (e) {
    console.error("[api/conhecimento POST]", e);
    return Response.json({ erro: "Não foi possível salvar agora." }, { status: 500 });
  }
}
