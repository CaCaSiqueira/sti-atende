import { sessaoDaApi } from "@/lib/auth";
import { gerarId, validarServico } from "@/lib/catalogo";
import { EntradaServico, erroDeFormato, servicoDaEntrada } from "@/lib/catalogo-api";
import { gravarServico, listarCatalogo } from "@/lib/catalogo-repo";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/** Códigos que não podem virar serviço porque já são rotas desta API. */
const RESERVADOS = ["testar"];

/** Catálogo completo (inclui desativados). Só a equipe da STI (o proxy também barra). */
export async function GET() {
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    return Response.json({ servicos: await listarCatalogo() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[api/catalogo]", e);
    return Response.json({ erro: "Não foi possível ler o catálogo agora." }, { status: 500 });
  }
}

/** Novo serviço. O código vem do nome; as regras de lib/catalogo.ts são conferidas antes de gravar. */
export async function POST(req: Request) {
  if (!(await permitir(`catalogo:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitas alterações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = EntradaServico.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: erroDeFormato(entrada.error) }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const catalogo = await listarCatalogo();
    const servico = servicoDaEntrada(gerarId(entrada.data.nome, [...catalogo.map((s) => s.id), ...RESERVADOS]), entrada.data);
    const erros = validarServico(servico, catalogo);
    if (erros.length) return Response.json({ erro: erros[0], erros }, { status: 400 });

    const r = await gravarServico(servico, true, sessao.usuario?.id ?? null);
    return r.ok ? Response.json({ servico: r.servico }, { status: 201 }) : Response.json({ erro: r.erro }, { status: r.status });
  } catch (e) {
    console.error("[api/catalogo POST]", e);
    return Response.json({ erro: "Não foi possível salvar agora." }, { status: 500 });
  }
}
